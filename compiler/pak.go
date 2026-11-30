package main

import (
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"hash/fnv"
	"image"
	"image/draw"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"

	_ "golang.org/x/image/bmp"
	_ "golang.org/x/image/webp"
)

const (
	maxTexSide   = 1024
	maxTexPixels = 512 * 512
)

type pakEntry struct {
	name  string
	kind  uint32 // 0 arquivo, 1 imagem
	data  []byte
	w, h  uint32
	dw    uint32
	dh    uint32
	strd  uint32
	flags uint32
	avg   uint32
}

type Stats struct {
	Files, Images, Skipped int
	Warnings               []string
	Bytes                  int
}

var imageExt = map[string]bool{".png": true, ".jpg": true, ".jpeg": true, ".gif": true, ".bmp": true, ".webp": true}
var skipExt = map[string]string{
	".mp3": "audio", ".ogg": "audio", ".wav": "audio", ".m4a": "audio", ".aac": "audio", ".flac": "audio", ".opus": "audio", ".weba": "audio", ".mid": "audio",
	".mp4": "video", ".webm": "video", ".mov": "video", ".avi": "video", ".mkv": "video",
	".exe": "executavel", ".iso": "imagem de disco", ".zip": "arquivo compactado", ".rar": "arquivo compactado", ".7z": "arquivo compactado",
	".psd": "arquivo do Photoshop", ".ttf": "fonte", ".otf": "fonte", ".woff": "fonte", ".woff2": "fonte", ".pdf": "pdf", ".bat": "script",
}

// converte imagem para RGBA do GS (alpha 0..128), reduzindo se precisar
func convertImage(path string) (*pakEntry, string, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, "", err
	}
	defer f.Close()
	return convertImageReader(f)
}

// imagens embutidas no codigo (data:image/...;base64,...) viram imagens do pacote.
// O runtime encontra pelo nome "__data/<fnv1a da URI>".
var dataImageRe = regexp.MustCompile(`data:image/(?:png|jpe?g|gif|webp|bmp);base64,[A-Za-z0-9+/]+=*`)

func dataImageName(uri []byte) string {
	h := fnv.New32a()
	h.Write(uri)
	return fmt.Sprintf("__data/%08x", h.Sum32())
}

func convertImageReader(f io.Reader) (*pakEntry, string, error) {
	img, _, err := image.Decode(f)
	if err != nil {
		return nil, "", fmt.Errorf("nao consegui ler a imagem: %v", err)
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w == 0 || h == 0 {
		return nil, "", fmt.Errorf("imagem vazia")
	}
	src := image.NewNRGBA(image.Rect(0, 0, w, h))
	draw.Draw(src, src.Bounds(), img, b.Min, draw.Src)
	dw, dh := w, h
	note := ""
	scale := 1.0
	if dw > maxTexSide || dh > maxTexSide {
		s := float64(maxTexSide) / float64(max(dw, dh))
		scale = s
	}
	if float64(dw)*scale*float64(dh)*scale > maxTexPixels {
		scale = sqrt(float64(maxTexPixels) / float64(dw*dh))
	}
	if scale < 1 {
		dw = max(1, int(float64(w)*scale))
		dh = max(1, int(float64(h)*scale))
		note = fmt.Sprintf("reduzida de %dx%d para %dx%d (limite da memoria de video do PS2)", w, h, dw, dh)
	}
	stride := (dw + 7) &^ 7
	out := make([]byte, stride*dh*4)
	opaque := true
	var sr, sg, sb, cnt uint64
	for y := 0; y < dh; y++ {
		y0 := y * h / dh
		y1 := max(y0+1, (y+1)*h/dh)
		for x := 0; x < dw; x++ {
			x0 := x * w / dw
			x1 := max(x0+1, (x+1)*w/dw)
			// media da area (com alpha pre-multiplicado para nao escurecer bordas)
			var r, g, bb, a, n uint64
			for yy := y0; yy < y1; yy++ {
				o := src.PixOffset(x0, yy)
				for xx := x0; xx < x1; xx++ {
					pa := uint64(src.Pix[o+3])
					r += uint64(src.Pix[o]) * pa
					g += uint64(src.Pix[o+1]) * pa
					bb += uint64(src.Pix[o+2]) * pa
					a += pa
					n++
					o += 4
				}
			}
			d := (y*stride + x) * 4
			if a > 0 {
				out[d] = byte(r / a)
				out[d+1] = byte(g / a)
				out[d+2] = byte(bb / a)
			}
			av := a / n
			if av < 255 {
				opaque = false
			}
			out[d+3] = byte((av + 1) >> 1)
			if av > 128 {
				sr += uint64(out[d])
				sg += uint64(out[d+1])
				sb += uint64(out[d+2])
				cnt++
			}
		}
	}
	e := &pakEntry{kind: 1, data: out, w: uint32(w), h: uint32(h), dw: uint32(dw), dh: uint32(dh), strd: uint32(stride)}
	if opaque {
		e.flags |= 1
	}
	if cnt > 0 {
		e.avg = uint32(sr/cnt)<<16 | uint32(sg/cnt)<<8 | uint32(sb/cnt)
	}
	return e, note, nil
}

func sqrt(x float64) float64 {
	z := x
	if z == 0 {
		return 0
	}
	for i := 0; i < 40; i++ {
		z = (z + x/z) / 2
	}
	return z
}

// BuildPak le a pasta do jogo e monta o GAME.PAK
func BuildPak(root, htmlRel string, cfg map[string]any, title string, log func(string)) ([]byte, *Stats, error) {
	st := &Stats{}
	var entries []*pakEntry
	dataSeen := map[string]bool{}
	var paths []string
	err := filepath.Walk(root, func(p string, info os.FileInfo, err error) error {
		if err != nil {
			return nil
		}
		name := info.Name()
		if info.IsDir() {
			if p != root && (strings.HasPrefix(name, ".") || name == "node_modules" || name == "__MACOSX") {
				return filepath.SkipDir
			}
			return nil
		}
		if strings.HasPrefix(name, ".") || strings.EqualFold(name, "Thumbs.db") || strings.EqualFold(name, "desktop.ini") {
			return nil
		}
		paths = append(paths, p)
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	sort.Strings(paths)
	for _, p := range paths {
		rel, _ := filepath.Rel(root, p)
		rel = filepath.ToSlash(rel)
		ext := strings.ToLower(filepath.Ext(p))
		if why, ok := skipExt[ext]; ok {
			st.Skipped++
			if why == "audio" {
				st.Warnings = append(st.Warnings, fmt.Sprintf("%s: audio ainda nao e suportado no PS2 - ignorado (o jogo roda sem som)", rel))
			} else {
				st.Warnings = append(st.Warnings, fmt.Sprintf("%s: %s nao e usado no PS2 - ignorado", rel, why))
			}
			continue
		}
		info, _ := os.Stat(p)
		if imageExt[ext] {
			e, note, err := convertImage(p)
			if err != nil {
				st.Warnings = append(st.Warnings, fmt.Sprintf("%s: %v", rel, err))
				continue
			}
			e.name = rel
			if note != "" {
				st.Warnings = append(st.Warnings, rel+": "+note)
			}
			entries = append(entries, e)
			st.Images++
			log(fmt.Sprintf("  imagem  %-40s %dx%d", rel, e.w, e.h))
			continue
		}
		if info.Size() > 8<<20 {
			st.Skipped++
			st.Warnings = append(st.Warnings, fmt.Sprintf("%s: arquivo grande demais (%d MB) - ignorado", rel, info.Size()>>20))
			continue
		}
		data, err := os.ReadFile(p)
		if err != nil {
			return nil, nil, err
		}
		// remove BOM UTF-8
		data = bytes.TrimPrefix(data, []byte{0xEF, 0xBB, 0xBF})
		// som/video/fontes embutidos em base64 nao funcionam no PS2: remove para economizar RAM
		if ext := strings.ToLower(filepath.Ext(p)); ext == ".html" || ext == ".htm" || ext == ".js" || ext == ".mjs" || ext == ".css" || ext == ".json" {
			before := len(data)
			data = embeddedMedia.ReplaceAll(data, []byte("data:$1;base64,"))
			if saved := before - len(data); saved > 4096 {
				st.Warnings = append(st.Warnings, fmt.Sprintf("%s: %.1f MB de som/fonte embutido removido (o PS2 roda sem som)", rel, float64(saved)/(1<<20)))
			}
		}
		if ext := strings.ToLower(filepath.Ext(p)); ext == ".html" || ext == ".htm" || ext == ".js" || ext == ".mjs" || ext == ".css" || ext == ".json" {
			for _, uri := range dataImageRe.FindAll(data, -1) {
				name := dataImageName(uri)
				if dataSeen[name] || len(uri) > 6<<20 {
					continue
				}
				dataSeen[name] = true
				raw, err := base64.StdEncoding.DecodeString(string(uri[bytes.IndexByte(uri, ',')+1:]))
				if err != nil {
					continue
				}
				e, _, err := convertImageReader(bytes.NewReader(raw))
				if err != nil {
					continue
				}
				e.name = name
				entries = append(entries, e)
				st.Images++
			}
		}
		entries = append(entries, &pakEntry{name: rel, kind: 0, data: data})
		st.Files++
		log(fmt.Sprintf("  arquivo %-40s %d bytes", rel, len(data)))
	}
	webgl := detectWebGL(entries, cfg)
	if webgl {
		log("  WebGL detectado: o Z-buffer do GS sera ativado")
	}
	manifest := map[string]any{"html": htmlRel, "config": cfg, "title": title, "webgl": webgl}
	mj, _ := json.Marshal(manifest)
	entries = append(entries, &pakEntry{name: "__h2p_manifest.json", data: mj})

	// layout: cabecalho(24) | dados alinhados em 128 | diretorio
	var buf bytes.Buffer
	buf.Write(make([]byte, 128))
	offs := make([]uint32, len(entries))
	for i, e := range entries {
		for buf.Len()%128 != 0 {
			buf.WriteByte(0)
		}
		offs[i] = uint32(buf.Len())
		buf.Write(e.data)
	}
	for buf.Len()%16 != 0 {
		buf.WriteByte(0)
	}
	dir := uint32(buf.Len())
	le := binary.LittleEndian
	w32 := func(v uint32) { var b [4]byte; le.PutUint32(b[:], v); buf.Write(b[:]) }
	for i, e := range entries {
		nb := []byte(e.name)
		w32(uint32(len(nb)))
		buf.Write(nb)
		w32(e.kind)
		w32(offs[i])
		w32(uint32(len(e.data)))
		if e.kind == 1 {
			w32(e.w)
			w32(e.h)
			w32(e.dw)
			w32(e.dh)
			w32(e.strd)
			w32(e.flags)
			w32(e.avg)
		}
	}
	out := buf.Bytes()
	copy(out[0:8], "H2PPAK01")
	le.PutUint32(out[8:], 1)
	le.PutUint32(out[12:], uint32(len(entries)))
	le.PutUint32(out[16:], dir)
	le.PutUint32(out[20:], uint32(len(out)))
	st.Bytes = len(out)
	return out, st, nil
}

var embeddedMedia = regexp.MustCompile(`data:((?:audio|video|font)/[A-Za-z0-9.+-]+|application/(?:x-)?font-[A-Za-z0-9.+-]+);base64,[A-Za-z0-9+/=]+`)

// detectWebGL decide se o jogo usa WebGL. ps2.json "webgl": true/false forca; "auto" (padrao) procura
// getContext('webgl') no codigo. Jogos Phaser tem fallback para canvas 2D (mais rapido no PS2), entao
// no modo auto ficam no canvas 2D.
func detectWebGL(entries []*pakEntry, cfg map[string]any) bool {
	switch v := cfg["webgl"].(type) {
	case bool:
		return v
	case string:
		if v == "sim" || v == "true" {
			return true
		}
		if v == "nao" || v == "não" || v == "false" {
			return false
		}
	}
	uses, phaser := false, false
	for _, e := range entries {
		if e.kind != 0 {
			continue
		}
		low := bytes.ToLower(e.data)
		if bytes.Contains(low, []byte("webgl")) {
			uses = true
		}
		if bytes.Contains(e.data, []byte("Phaser.AUTO")) || bytes.Contains(e.data, []byte("Phaser.CANVAS")) || bytes.Contains(e.data, []byte("Phaser v3")) {
			phaser = true
		}
	}
	return uses && !phaser
}

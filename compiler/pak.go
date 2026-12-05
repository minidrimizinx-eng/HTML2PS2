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

// opcoes da conversao atual (preenchidas pelo BuildPak a partir do perfil / ps2.json)
var curOpts = buildOpts{texPixels: 512 * 512, texSide: 1024, audioRate: 22050}

type pakEntry struct {
	name  string
	kind  uint32 // 0 arquivo, 1 imagem, 2 som
	data  []byte
	w, h  uint32
	dw    uint32
	dh    uint32
	strd  uint32
	flags uint32
	avg   uint32
}

type Stats struct {
	Files, Images, Sounds, Skipped int
	Deduped                        int
	Warnings                       []string
	Bytes                          int
}

var imageExt = map[string]bool{".png": true, ".jpg": true, ".jpeg": true, ".gif": true, ".bmp": true, ".webp": true}
var skipExt = map[string]string{
	".m4a": "audio", ".aac": "audio", ".flac": "audio", ".opus": "audio", ".weba": "audio", ".mid": "audio",
	".mp4": "video", ".webm": "video", ".mov": "video", ".avi": "video", ".mkv": "video",
	".exe": "executavel", ".iso": "imagem de disco", ".zip": "arquivo compactado", ".rar": "arquivo compactado", ".7z": "arquivo compactado",
	".psd": "arquivo do Photoshop", ".ttf": "fonte", ".otf": "fonte", ".woff": "fonte", ".woff2": "fonte", ".pdf": "pdf", ".bat": "script",
}

// skipKind: nome do tipo de arquivo ignorado no idioma atual
func skipKind(why string) string {
	en := map[string]string{"video": "video", "executavel": "executable", "imagem de disco": "disc image", "arquivo compactado": "archive",
		"arquivo do Photoshop": "Photoshop file", "fonte": "font file", "pdf": "PDF", "script": "script"}
	return T(en[why], why)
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
		return nil, "", fmt.Errorf(T("could not read the image: %v", "nao consegui ler a imagem: %v"), err)
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w == 0 || h == 0 {
		return nil, "", fmt.Errorf(T("empty image", "imagem vazia"))
	}
	src := image.NewNRGBA(image.Rect(0, 0, w, h))
	draw.Draw(src, src.Bounds(), img, b.Min, draw.Src)
	dw, dh := w, h
	note := ""
	scale := 1.0
	maxTexSide, maxTexPixels := curOpts.texSide, curOpts.texPixels
	if dw > maxTexSide || dh > maxTexSide {
		s := float64(maxTexSide) / float64(max(dw, dh))
		scale = s
	}
	if float64(dw)*scale*float64(dh)*scale > float64(maxTexPixels) {
		scale = sqrt(float64(maxTexPixels) / float64(dw*dh))
	}
	if scale < 1 {
		dw = max(1, int(float64(w)*scale))
		dh = max(1, int(float64(h)*scale))
		if maxTexPixels < 512*512 {
			note = fmt.Sprintf(T("resized from %dx%d to %dx%d (lighter images option)", "reduzida de %dx%d para %dx%d (opcao de imagens mais leves)"), w, h, dw, dh)
		} else {
			note = fmt.Sprintf(T("resized from %dx%d to %dx%d (PS2 video memory limit)", "reduzida de %dx%d para %dx%d (limite da memoria de video do PS2)"), w, h, dw, dh)
		}
	}
	stride := (dw + 7) &^ 7
	out := make([]byte, stride*dh*4)
	opaque := true
	binAlpha := true // so alpha 0 ou 255 (pode virar 16 bits sem perder nada)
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
				if av > 8 {
					binAlpha = false
				}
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
	if curOpts.tex16 == 2 || (curOpts.tex16 == 1 && binAlpha) {
		to16(e)
	}
	return e, note, nil
}

// to16 converte a imagem para RGBA 5551 (metade da RAM e da VRAM; o PS2 desenha mais rapido)
func to16(e *pakEntry) {
	n := len(e.data) / 4
	out := make([]byte, n*2)
	// pontilhado ordenado 2x2 para nao criar faixas em degrades
	dith := [4]int{0, 4, 6, 2}
	stride := int(e.strd)
	for i := 0; i < n; i++ {
		x, y := i%stride, i/stride
		d := dith[(y&1)*2+(x&1)]
		c := func(v byte) uint16 {
			k := (int(v) + d) >> 3
			if k > 31 {
				k = 31
			}
			return uint16(k)
		}
		px := e.data[i*4:]
		v := c(px[0]) | c(px[1])<<5 | c(px[2])<<10
		if px[3] >= 64 {
			v |= 0x8000
		}
		out[i*2] = byte(v)
		out[i*2+1] = byte(v >> 8)
	}
	e.data = out
	e.flags |= 2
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
	cfg = applyProfile(cfg)
	curOpts = optsFrom(cfg)
	log(fmt.Sprintf(T("  performance profile: %s", "  perfil de desempenho: %s"), profileLabels[curOpts.profile]))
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
				st.Warnings = append(st.Warnings, fmt.Sprintf(T("%s: this audio format is not supported - skipped (convert it to .mp3, .ogg or .wav)",
					"%s: formato de som nao suportado - ignorado (converta para .mp3, .ogg ou .wav)"), rel))
			} else {
				st.Warnings = append(st.Warnings, fmt.Sprintf(T("%s: %s is not used on the PS2 - skipped", "%s: tipo de arquivo nao usado no PS2 (%s) - ignorado"), rel, skipKind(why)))
			}
			continue
		}
		info, _ := os.Stat(p)
		if audioExt[ext] {
			if curOpts.audioRate == 0 {
				st.Skipped++
				continue
			}
			if info.Size() > 48<<20 {
				st.Skipped++
				st.Warnings = append(st.Warnings, fmt.Sprintf(T("%s: sound too large (%d MB) - skipped", "%s: som grande demais (%d MB) - ignorado"), rel, info.Size()>>20))
				continue
			}
			raw, err := os.ReadFile(p)
			if err != nil {
				return nil, nil, err
			}
			e, note, err := convertAudio(raw, ext, curOpts.audioRate, curOpts.audioStereo)
			if err != nil {
				st.Skipped++
				st.Warnings = append(st.Warnings, fmt.Sprintf("%s: %v", rel, err))
				continue
			}
			e.name = rel
			entries = append(entries, e)
			st.Sounds++
			log(fmt.Sprintf(T("  sound   %-40s %s, %d KB", "  som     %-40s %s, %d KB"), rel, note, len(e.data)>>10))
			continue
		}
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
			log(fmt.Sprintf(T("  image   %-40s %dx%d", "  imagem  %-40s %dx%d"), rel, e.w, e.h))
			continue
		}
		if info.Size() > 8<<20 {
			st.Skipped++
			st.Warnings = append(st.Warnings, fmt.Sprintf(T("%s: file too large (%d MB) - skipped", "%s: arquivo grande demais (%d MB) - ignorado"), rel, info.Size()>>20))
			continue
		}
		data, err := os.ReadFile(p)
		if err != nil {
			return nil, nil, err
		}
		// remove BOM UTF-8
		data = bytes.TrimPrefix(data, []byte{0xEF, 0xBB, 0xBF})
		isText := ext == ".html" || ext == ".htm" || ext == ".js" || ext == ".mjs" || ext == ".css" || ext == ".json"
		// som embutido em base64: converte para o formato do PS2 e troca a URI por um marcador curto
		if isText {
			n0 := st.Sounds
			data = embeddedAudio.ReplaceAllFunc(data, func(uri []byte) []byte {
				if curOpts.audioRate == 0 {
					return []byte("data:audio/wav;base64,")
				}
				name := "__snd/" + dataImageName(uri)[7:]
				if !dataSeen[name] {
					raw, err := base64.StdEncoding.DecodeString(strings.TrimRight(string(uri[bytes.IndexByte(uri, ',')+1:]), "="))
					if err != nil {
						raw, err = base64.RawStdEncoding.DecodeString(strings.TrimRight(string(uri[bytes.IndexByte(uri, ',')+1:]), "="))
					}
					if err != nil {
						return uri
					}
					e, _, err := convertAudio(raw, "", curOpts.audioRate, curOpts.audioStereo)
					if err != nil {
						return []byte("data:audio/wav;base64,")
					}
					dataSeen[name] = true
					e.name = name
					entries = append(entries, e)
					st.Sounds++
				}
				return []byte("data:audio/x-h2p;base64," + base64.StdEncoding.EncodeToString([]byte("H2PSND"+name)))
			})
			if k := st.Sounds - n0; k > 0 {
				log(fmt.Sprintf(T("  sound   %d embedded sound(s) in %s converted", "  som     %d som(ns) embutido(s) em %s convertido(s)"), k, rel))
			}
			// video/fontes embutidos em base64 nao funcionam no PS2: remove para economizar RAM
			before := len(data)
			data = embeddedMedia.ReplaceAllFunc(data, func(m []byte) []byte {
				if bytes.HasPrefix(m, []byte("data:audio/x-h2p;")) {
					return m
				}
				return append([]byte("data:"), append(embeddedMedia.FindSubmatch(m)[1], ";base64,"...)...)
			})
			if saved := before - len(data); saved > 4096 {
				st.Warnings = append(st.Warnings, fmt.Sprintf(T("%s: %.1f MB of embedded video/font removed", "%s: %.1f MB de video/fonte embutido removido"), rel, float64(saved)/(1<<20)))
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
		if curOpts.minify && isText {
			before := len(data)
			data = minifyCode(data, ext)
			if before-len(data) > 1024 {
				log(fmt.Sprintf(T("  compressed %s: %d -> %d KB", "  compactado %s: %d -> %d KB"), rel, before>>10, len(data)>>10))
			}
		}
		entries = append(entries, &pakEntry{name: rel, kind: 0, data: data})
		st.Files++
		log(fmt.Sprintf(T("  file    %-40s %d bytes", "  arquivo %-40s %d bytes"), rel, len(data)))
	}
	webgl := detectWebGL(entries, cfg)
	if webgl {
		log(T("  WebGL detected: the GS Z-buffer will be enabled", "  WebGL detectado: o Z-buffer do GS sera ativado"))
	}
	manifest := map[string]any{"html": htmlRel, "config": cfg, "title": title, "webgl": webgl}
	mj, _ := json.Marshal(manifest)
	entries = append(entries, &pakEntry{name: "__h2p_manifest.json", data: mj})

	// layout: cabecalho(24) | dados alinhados em 128 | diretorio
	var buf bytes.Buffer
	buf.Write(make([]byte, 128))
	offs := make([]uint32, len(entries))
	seen := map[string]uint32{} // arquivos/imagens/sons repetidos ficam uma vez so no pacote
	for i, e := range entries {
		key := ""
		if len(e.data) >= 256 {
			key = fmt.Sprintf("%d:%d:%x", e.kind, len(e.data), fnvSum(e.data))
			if o, ok := seen[key]; ok && bytes.Equal(buf.Bytes()[o:int(o)+len(e.data)], e.data) {
				offs[i] = o
				st.Deduped++
				continue
			}
		}
		for buf.Len()%128 != 0 {
			buf.WriteByte(0)
		}
		offs[i] = uint32(buf.Len())
		buf.Write(e.data)
		if key != "" {
			seen[key] = offs[i]
		}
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
		if e.kind == 2 {
			w32(e.w)
			w32(e.h)
			w32(e.dw)
			w32(e.dh)
		}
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

var embeddedAudio = regexp.MustCompile(`data:audio/(?:mpeg|mp3|ogg|wav|wave|x-wav|vnd\.wave|vorbis)(?:;[A-Za-z0-9=.-]+)*;base64,[A-Za-z0-9+/]+=*`)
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

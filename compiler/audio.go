// Conversao de som: mp3 / ogg / wav -> IMA ADPCM 4 bits (formato lido pelo mixer do PS2)
package main

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"io"
	"math"

	mp3 "github.com/hajimehoshi/go-mp3"
	"github.com/jfreymuth/oggvorbis"
)

const auBlock = 1024 // quadros por bloco (igual ao AU_BLK do runtime)

var audioExt = map[string]bool{".mp3": true, ".ogg": true, ".oga": true, ".wav": true}

// pcmAudio: amostras float32 por canal
type pcmAudio struct {
	rate int
	ch   [][]float32
}

func (p *pcmAudio) frames() int {
	if len(p.ch) == 0 {
		return 0
	}
	return len(p.ch[0])
}

func decodeAudio(data []byte, ext string) (*pcmAudio, error) {
	switch ext {
	case ".mp3":
		return decodeMP3(data)
	case ".ogg", ".oga":
		return decodeOgg(data)
	case ".wav":
		return decodeWAV(data)
	}
	// descobre pelo conteudo (data: URI)
	switch {
	case len(data) > 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WAVE":
		return decodeWAV(data)
	case len(data) > 4 && string(data[:4]) == "OggS":
		return decodeOgg(data)
	default:
		return decodeMP3(data)
	}
}

func decodeMP3(data []byte) (*pcmAudio, error) {
	d, err := mp3.NewDecoder(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf(T("invalid mp3: %v", "mp3 invalido: %v"), err)
	}
	raw, err := io.ReadAll(d)
	if err != nil && len(raw) == 0 {
		return nil, fmt.Errorf(T("invalid mp3: %v", "mp3 invalido: %v"), err)
	}
	n := len(raw) / 4 // go-mp3 entrega sempre estereo 16 bits
	p := &pcmAudio{rate: d.SampleRate(), ch: [][]float32{make([]float32, n), make([]float32, n)}}
	for i := 0; i < n; i++ {
		p.ch[0][i] = float32(int16(binary.LittleEndian.Uint16(raw[i*4:]))) / 32768
		p.ch[1][i] = float32(int16(binary.LittleEndian.Uint16(raw[i*4+2:]))) / 32768
	}
	return p, nil
}

func decodeOgg(data []byte) (*pcmAudio, error) {
	s, format, err := oggvorbis.ReadAll(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf(T("invalid ogg: %v", "ogg invalido: %v"), err)
	}
	c := format.Channels
	if c < 1 {
		return nil, fmt.Errorf(T("ogg has no channels", "ogg sem canais"))
	}
	n := len(s) / c
	p := &pcmAudio{rate: format.SampleRate}
	for k := 0; k < c && k < 2; k++ {
		ch := make([]float32, n)
		for i := 0; i < n; i++ {
			ch[i] = s[i*c+k]
		}
		p.ch = append(p.ch, ch)
	}
	return p, nil
}

func decodeWAV(data []byte) (*pcmAudio, error) {
	if len(data) < 44 || string(data[:4]) != "RIFF" || string(data[8:12]) != "WAVE" {
		return nil, fmt.Errorf(T("invalid wav", "wav invalido"))
	}
	le := binary.LittleEndian
	var fmtTag, chans, bits int
	rate := 0
	var pcm []byte
	for p := 12; p+8 <= len(data); {
		id := string(data[p : p+4])
		ln := int(le.Uint32(data[p+4:]))
		body := data[p+8:]
		if ln > len(body) {
			ln = len(body)
		}
		switch id {
		case "fmt ":
			if ln >= 16 {
				fmtTag = int(le.Uint16(body))
				chans = int(le.Uint16(body[2:]))
				rate = int(le.Uint32(body[4:]))
				bits = int(le.Uint16(body[14:]))
				if fmtTag == 0xFFFE && ln >= 26 {
					fmtTag = int(le.Uint16(body[24:]))
				}
			}
		case "data":
			pcm = body[:ln]
		}
		p += 8 + ln + ln&1
	}
	if pcm == nil || chans < 1 || rate <= 0 {
		return nil, fmt.Errorf(T("wav has no data", "wav sem dados"))
	}
	bps := bits / 8
	if !(fmtTag == 1 && bps >= 1 && bps <= 4) && !(fmtTag == 3 && bps == 4) {
		return nil, fmt.Errorf(T("compressed wav (format %d) is not supported; save it as PCM, mp3 or ogg", "wav em formato comprimido (codigo %d) nao suportado; salve como PCM, mp3 ou ogg"), fmtTag)
	}
	n := len(pcm) / (bps * chans)
	p := &pcmAudio{rate: rate}
	for k := 0; k < chans && k < 2; k++ {
		ch := make([]float32, n)
		for i := 0; i < n; i++ {
			q := pcm[(i*chans+k)*bps:]
			var v float32
			switch {
			case fmtTag == 3:
				v = math.Float32frombits(le.Uint32(q))
			case bps == 1:
				v = (float32(q[0]) - 128) / 128
			case bps == 2:
				v = float32(int16(le.Uint16(q))) / 32768
			case bps == 3:
				v = float32(int32(uint32(q[0])<<8|uint32(q[1])<<16|uint32(q[2])<<24)) / 2147483648
			default:
				v = float32(int32(le.Uint32(q))) / 2147483648
			}
			ch[i] = v
		}
		p.ch = append(p.ch, ch)
	}
	return p, nil
}

// resample muda a taxa (filtro passa-baixa simples ao reduzir + interpolacao linear)
func resample(x []float32, from, to int) []float32 {
	if from == to || len(x) == 0 {
		return x
	}
	ratio := float64(from) / float64(to)
	src := x
	if ratio > 1.01 {
		// media movel com largura ~ratio (corta o que nao cabe na taxa nova)
		w := int(math.Ceil(ratio))
		src = make([]float32, len(x))
		var acc float64
		for i := range x {
			acc += float64(x[i])
			if i >= w {
				acc -= float64(x[i-w])
			}
			cnt := w
			if i+1 < w {
				cnt = i + 1
			}
			src[i] = float32(acc / float64(cnt))
		}
	}
	n := int(float64(len(x)) / ratio)
	out := make([]float32, n)
	shift := 0.0
	if ratio > 1.01 {
		shift = (math.Ceil(ratio) - 1) / 2 // compensa o atraso da media
	}
	for i := 0; i < n; i++ {
		pos := float64(i)*ratio + shift
		k := int(pos)
		f := float32(pos - float64(k))
		if k+1 < len(src) {
			out[i] = src[k] + (src[k+1]-src[k])*f
		} else if k < len(src) {
			out[i] = src[k]
		}
	}
	return out
}

var imaStep = [89]int{7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
	130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552,
	1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635,
	13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767}
var imaIdx = [16]int{-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8}

type imaState struct{ pred, idx int }

func (s *imaState) encode(sample int) byte {
	step := imaStep[s.idx]
	diff := sample - s.pred
	var nib byte
	if diff < 0 {
		nib = 8
		diff = -diff
	}
	vd := step >> 3
	if diff >= step {
		nib |= 4
		diff -= step
		vd += step
	}
	step >>= 1
	if diff >= step {
		nib |= 2
		diff -= step
		vd += step
	}
	step >>= 1
	if diff >= step {
		nib |= 1
		vd += step
	}
	if nib&8 != 0 {
		s.pred -= vd
	} else {
		s.pred += vd
	}
	if s.pred > 32767 {
		s.pred = 32767
	} else if s.pred < -32768 {
		s.pred = -32768
	}
	s.idx += imaIdx[nib]
	if s.idx < 0 {
		s.idx = 0
	} else if s.idx > 88 {
		s.idx = 88
	}
	return nib
}

// encodeIMA gera os blocos: para cada bloco, para cada canal: [pred s16][idx][0] + auBlock/2 bytes
func encodeIMA(chs [][]float32) []byte {
	n := len(chs[0])
	nb := (n + auBlock - 1) / auBlock
	if nb == 0 {
		nb = 1
	}
	st := make([]imaState, len(chs))
	out := make([]byte, 0, nb*len(chs)*(4+auBlock/2))
	for b := 0; b < nb; b++ {
		for c, ch := range chs {
			s := &st[c]
			out = append(out, byte(s.pred), byte(uint16(int16(s.pred))>>8), byte(s.idx), 0)
			var cur byte
			for i := 0; i < auBlock; i++ {
				k := b*auBlock + i
				v := 0
				if k < n {
					f := ch[k]
					if f > 1 {
						f = 1
					} else if f < -1 {
						f = -1
					}
					v = int(math.Round(float64(f) * 32767))
				}
				nib := s.encode(v)
				if i&1 == 0 {
					cur = nib
				} else {
					out = append(out, cur|nib<<4)
				}
			}
		}
	}
	return out
}

// convertAudio decodifica e converte para a taxa/canais escolhidos
func convertAudio(data []byte, ext string, rate int, stereo bool) (*pakEntry, string, error) {
	p, err := decodeAudio(data, ext)
	if err != nil {
		return nil, "", err
	}
	if p.frames() == 0 {
		return nil, "", fmt.Errorf(T("empty sound", "som vazio"))
	}
	chs := p.ch
	if !stereo || len(chs) == 1 {
		if len(chs) > 1 {
			m := make([]float32, len(chs[0]))
			for i := range m {
				m[i] = (chs[0][i] + chs[1][i]) * 0.5
			}
			chs = [][]float32{m}
		}
	}
	outRate := rate
	if p.rate < outRate {
		outRate = p.rate // nunca aumenta a taxa (so gastaria memoria)
	}
	for i := range chs {
		chs[i] = resample(chs[i], p.rate, outRate)
	}
	frames := len(chs[0])
	e := &pakEntry{kind: 2, data: encodeIMA(chs), w: uint32(outRate), h: uint32(len(chs)), dw: uint32(frames), dh: auBlock}
	secs := float64(frames) / float64(outRate)
	note := fmt.Sprintf("%.1f s, %d Hz %s", secs, outRate, map[bool]string{true: T("stereo", "estereo"), false: "mono"}[len(chs) == 2])
	return e, note, nil
}

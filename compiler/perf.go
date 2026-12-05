// HTML2PS2 NEXT: perfis e opcoes de desempenho
package main

import (
	"fmt"
	"strings"
)

// perfis: valores usados quando o ps2.json nao define a opcao
var profileNames = []string{"qualidade", "equilibrado", "leve", "ultraleve"}
var profiles = map[string]map[string]any{
	"qualidade":   {"audio": "alta", "texturas": "alta", "texturas_16bit": false, "minificar_js": false, "fps_alvo": 60, "console": true, "efeitos": "completos", "gc": "normal"},
	"equilibrado": {"audio": "normal", "texturas": "alta", "texturas_16bit": false, "minificar_js": false, "fps_alvo": 60, "console": true, "efeitos": "completos", "gc": "normal"},
	"leve":        {"audio": "normal", "texturas": "media", "texturas_16bit": "auto", "minificar_js": true, "fps_alvo": 60, "console": false, "efeitos": "simples", "gc": "normal"},
	"ultraleve":   {"audio": "baixa", "texturas": "baixa", "texturas_16bit": true, "minificar_js": true, "fps_alvo": 30, "console": false, "efeitos": "simples", "gc": "menos_memoria"},
}

// chaves de desempenho (na ordem do menu)
var perfKeys = []string{"audio", "texturas", "texturas_16bit", "minificar_js", "fps_alvo", "console", "efeitos", "gc"}

func profileOf(cfg map[string]any) string {
	if p, ok := cfg["perfil"].(string); ok {
		p = strings.ToLower(strings.ReplaceAll(strings.TrimSpace(p), "-", ""))
		p = strings.ReplaceAll(p, " ", "")
		if _, ok := profiles[p]; ok {
			return p
		}
	}
	return "equilibrado"
}

// applyProfile devolve uma copia do cfg com todas as opcoes de desempenho preenchidas
func applyProfile(cfg map[string]any) map[string]any {
	out := map[string]any{}
	for k, v := range cfg {
		out[k] = v
	}
	p := profileOf(cfg)
	out["perfil"] = p
	for k, v := range profiles[p] {
		if _, ok := out[k]; !ok {
			out[k] = v
		}
	}
	return out
}

type buildOpts struct {
	audioRate    int // 0 = sem som
	audioStereo  bool
	texPixels    int
	texSide      int
	tex16        int // 0 nunca, 1 auto (so imagens com transparencia "liga/desliga"), 2 sempre
	minify       bool
	profile      string
	audioQuality string
}

func truthy(v any) bool {
	switch x := v.(type) {
	case bool:
		return x
	case string:
		x = strings.ToLower(x)
		return x == "sim" || x == "true" || x == "1" || x == "auto"
	case float64:
		return x != 0
	case int:
		return x != 0
	}
	return false
}

func optsFrom(cfg map[string]any) buildOpts {
	o := buildOpts{texPixels: 512 * 512, texSide: 1024, profile: profileOf(cfg)}
	q, _ := cfg["audio"].(string)
	if b, ok := cfg["audio"].(bool); ok && !b {
		q = "desligado"
	}
	switch q {
	case "desligado":
		o.audioRate = 0
	case "baixa":
		o.audioRate = 11025
	case "alta":
		o.audioRate, o.audioStereo = 32000, true
	default:
		q = "normal"
		o.audioRate = 22050
	}
	o.audioQuality = q
	switch cfg["texturas"] {
	case "media":
		o.texPixels, o.texSide = 320*320, 1024
	case "baixa":
		o.texPixels, o.texSide = 192*192, 512
	}
	switch v := cfg["texturas_16bit"].(type) {
	case string:
		if v == "auto" {
			o.tex16 = 1
		} else if truthy(v) {
			o.tex16 = 2
		}
	case bool:
		if v {
			o.tex16 = 2
		}
	}
	o.minify = truthy(cfg["minificar_js"])
	return o
}

// descricoes para o menu e para o relatorio (refeitas por initLabels quando o idioma muda)
var perfLabels, profileLabels, profileDesc map[string]string

func initLabels() {
	perfLabels = map[string]string{
		"audio": T("Sound", "Som"), "texturas": T("Image quality", "Qualidade das imagens"), "texturas_16bit": T("16-bit images", "Imagens em 16 bits"),
		"minificar_js": T("Compress JavaScript", "Compactar o JavaScript"), "fps_alvo": T("Frames per second", "Quadros por segundo"),
		"console": T("Console messages", "Mensagens do console"), "efeitos": T("Canvas effects", "Efeitos do canvas"),
		"gc": T("Garbage collection (memory)", "Coleta de lixo (memória)"),
	}
	profileLabels = map[string]string{
		"qualidade":   T("Best quality", "Qualidade máxima"),
		"equilibrado": T("Balanced", "Equilibrado"),
		"leve":        T("Light", "Leve"),
		"ultraleve":   T("Ultra light", "Ultra leve"),
	}
	profileDesc = map[string]string{
		"qualidade":   T("stereo sound, full-size images", "som estéreo, imagens completas"),
		"equilibrado": T("default, same as the browser", "padrão, igual ao navegador"),
		"leve":        T("smaller images, compressed JS, no shadows", "imagens menores, JS compacto, sem sombras"),
		"ultraleve":   T("fixed 30 fps, small images, 16-bit, light sound", "30 fps fixos, imagens pequenas, 16 bits, som leve"),
	}
}

func init() { initLabels() }

func perfValueLabel(k string, v any) string {
	s := fmt.Sprint(v)
	switch k {
	case "audio":
		return map[string]string{"desligado": T("Off", "Desligado"), "baixa": T("Low (11 kHz mono)", "Baixa (11 kHz mono)"), "normal": T("Normal (22 kHz mono)", "Normal (22 kHz mono)"), "alta": T("High (32 kHz stereo)", "Alta (32 kHz estéreo)")}[s]
	case "texturas":
		return map[string]string{"alta": T("High (up to 512x512)", "Alta (até 512x512)"), "media": T("Medium (up to 320x320)", "Média (até 320x320)"), "baixa": T("Low (up to 192x192)", "Baixa (até 192x192)")}[s]
	case "texturas_16bit":
		switch s {
		case "auto":
			return T("Automatic (sprites without semi-transparency)", "Automático (sprites sem meia-transparência)")
		case "true", "sim":
			return T("Always (half the memory)", "Sempre (metade da memória)")
		}
		return T("No (full colors)", "Não (cores completas)")
	case "minificar_js", "console":
		if truthy(v) {
			if k == "console" {
				return T("On", "Ligado")
			}
			return T("Yes", "Sim")
		}
		if k == "console" {
			return T("Off (faster)", "Desligado (mais rápido)")
		}
		return T("No", "Não")
	case "fps_alvo":
		switch s {
		case "30":
			return T("30 (stable)", "30 (estável)")
		case "20":
			return T("20 (lighter)", "20 (mais leve)")
		}
		return T("60 (maximum)", "60 (máximo)")
	case "efeitos":
		if s == "simples" {
			return T("Simple (no shadows)", "Simples (sem sombras)")
		}
		return T("Full", "Completos")
	case "gc":
		return map[string]string{"normal": "Normal", "menos_pausas": T("Fewer pauses (uses more RAM)", "Menos pausas (usa mais RAM)"), "menos_memoria": T("Less memory (more collections)", "Menos memória (mais coletas)")}[s]
	}
	return s
}

var perfChoices = map[string][]any{
	"audio":          {"desligado", "baixa", "normal", "alta"},
	"texturas":       {"alta", "media", "baixa"},
	"texturas_16bit": {false, "auto", true},
	"minificar_js":   {false, true},
	"fps_alvo":       {60, 30, 20},
	"console":        {true, false},
	"efeitos":        {"completos", "simples"},
	"gc":             {"normal", "menos_pausas", "menos_memoria"},
}

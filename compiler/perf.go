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

// descricoes para o menu e para o relatorio
var perfLabels = map[string]string{
	"audio": "Som", "texturas": "Qualidade das imagens", "texturas_16bit": "Imagens em 16 bits",
	"minificar_js": "Compactar o JavaScript", "fps_alvo": "Quadros por segundo", "console": "Mensagens do console",
	"efeitos": "Efeitos do canvas", "gc": "Coleta de lixo (memória)",
}

func perfValueLabel(k string, v any) string {
	s := fmt.Sprint(v)
	switch k {
	case "audio":
		return map[string]string{"desligado": "Desligado", "baixa": "Baixa (11 kHz mono)", "normal": "Normal (22 kHz mono)", "alta": "Alta (32 kHz estéreo)"}[s]
	case "texturas":
		return map[string]string{"alta": "Alta (até 512x512)", "media": "Média (até 320x320)", "baixa": "Baixa (até 192x192)"}[s]
	case "texturas_16bit":
		switch s {
		case "auto":
			return "Automático (sprites sem meia-transparência)"
		case "true", "sim":
			return "Sempre (metade da memória)"
		}
		return "Não (cores completas)"
	case "minificar_js", "console":
		if truthy(v) {
			if k == "console" {
				return "Ligado"
			}
			return "Sim"
		}
		if k == "console" {
			return "Desligado (mais rápido)"
		}
		return "Não"
	case "fps_alvo":
		switch s {
		case "30":
			return "30 (estável)"
		case "20":
			return "20 (mais leve)"
		}
		return "60 (máximo)"
	case "efeitos":
		if s == "simples" {
			return "Simples (sem sombras)"
		}
		return "Completos"
	case "gc":
		return map[string]string{"normal": "Normal", "menos_pausas": "Menos pausas (usa mais RAM)", "menos_memoria": "Menos memória (mais coletas)"}[s]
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

var profileLabels = map[string]string{
	"qualidade":   "Qualidade máxima",
	"equilibrado": "Equilibrado",
	"leve":        "Leve",
	"ultraleve":   "Ultra leve",
}
var profileDesc = map[string]string{
	"qualidade":   "som estéreo, imagens completas",
	"equilibrado": "padrão, igual ao navegador",
	"leve":        "imagens menores, JS compacto, sem sombras",
	"ultraleve":   "30 fps fixos, imagens pequenas, 16 bits, som leve",
}

// Idioma do programa (so o compilador no PC; o runtime do PS2 nao muda).
// Padrao: ingles. Muda pelo menu ([L]), pela opcao -lang en|pt ou pela variavel H2P_LANG.
package main

import (
	"os"
	"strings"
)

var lang = "en"

// T devolve o texto no idioma atual: T("english", "portugues")
func T(en, pt string) string {
	if lang == "pt" {
		return pt
	}
	return en
}

// normLang aceita "en", "english", "ingles", "pt", "pt-br", "portugues"...
func normLang(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	switch {
	case s == "":
		return ""
	case strings.HasPrefix(s, "pt"), strings.HasPrefix(s, "por"), s == "br":
		return "pt"
	case strings.HasPrefix(s, "en"), strings.HasPrefix(s, "ing"), s == "us":
		return "en"
	}
	return ""
}

// pickLang decide o idioma: opcao -lang > H2P_LANG > preferencia salva > ingles
func pickLang(flagVal string, p *prefs) {
	lang = "en"
	if l := normLang(p.Lang); l != "" {
		lang = l
	}
	if l := normLang(os.Getenv("H2P_LANG")); l != "" {
		lang = l
	}
	if l := normLang(flagVal); l != "" {
		lang = l
	}
}

func langName(l string) string {
	if l == "pt" {
		return "Português (Brasil)"
	}
	return "English (US)"
}

// ---------------------------------------------------------------- nomes em ingles para o ps2.json e as opcoes

// chaves do ps2.json em ingles -> nome interno (o runtime do PS2 usa os nomes em portugues)
var cfgKeyAlias = map[string]string{
	"title": "titulo", "background": "fundo", "screen": "tela", "keyboard": "teclado", "controls": "controles",
	"profile": "perfil", "textures": "texturas", "textures_16bit": "texturas_16bit", "minify_js": "minificar_js",
	"target_fps": "fps_alvo", "effects": "efeitos", "diagnostics": "diagnostico",
}

// valores em ingles -> valor interno, por chave
var cfgValAlias = map[string]map[string]any{
	"perfil":         {"quality": "qualidade", "balanced": "equilibrado", "light": "leve", "ultralight": "ultraleve", "ultra_light": "ultraleve", "ultra-light": "ultraleve"},
	"audio":          {"off": "desligado", "low": "baixa", "high": "alta", "medium": "normal"},
	"texturas":       {"high": "alta", "medium": "media", "low": "baixa", "média": "media"},
	"tela":           {"fill": "preencher", "stretch": "preencher", "automatic": "auto"},
	"fps":            {"detail": "detalhe", "detailed": "detalhe", "graph": "grafico", "gráfico": "grafico", "yes": true, "on": true, "no": false, "off": false},
	"efeitos":        {"full": "completos", "simple": "simples"},
	"gc":             {"less_pauses": "menos_pausas", "fewer_pauses": "menos_pausas", "less_memory": "menos_memoria", "low_memory": "menos_memoria"},
	"webgl":          {"yes": true, "on": true, "no": false, "off": false},
	"texturas_16bit": {"yes": true, "always": true, "no": false, "never": false},
	"minificar_js":   {"yes": true, "no": false},
	"console":        {"yes": true, "on": true, "no": false, "off": false},
}

// normalizeCfg troca chaves/valores em ingles pelos nomes internos (sem mexer no que ja esta em portugues)
func normalizeCfg(cfg map[string]any) {
	for en, pt := range cfgKeyAlias {
		if v, ok := cfg[en]; ok {
			if _, has := cfg[pt]; !has {
				cfg[pt] = v
			}
			delete(cfg, en)
		}
	}
	for k, m := range cfgValAlias {
		if s, ok := cfg[k].(string); ok {
			if v, ok2 := m[strings.ToLower(strings.TrimSpace(s))]; ok2 {
				cfg[k] = v
			}
		}
	}
}

// normValue: mesmo para um valor solto (opcoes -profile / -audio da linha de comando)
func normValue(key, s string) string {
	if v, ok := cfgValAlias[key][strings.ToLower(strings.TrimSpace(s))]; ok {
		if vs, ok2 := v.(string); ok2 {
			return vs
		}
	}
	return s
}

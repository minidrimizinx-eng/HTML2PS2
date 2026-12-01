// HTML2PS2 NEXT: compacta JavaScript/CSS (menos RAM no PS2 e o QuickJS compila mais rapido)
package main

import (
	"bytes"
	"hash/fnv"
	"regexp"

	"github.com/tdewolff/minify/v2"
	"github.com/tdewolff/minify/v2/css"
	"github.com/tdewolff/minify/v2/js"
)

var minifier = func() *minify.M {
	m := minify.New()
	m.Add("text/css", &css.Minifier{})
	m.Add("application/javascript", &js.Minifier{KeepVarNames: false})
	return m
}()

var scriptBlock = regexp.MustCompile(`(?is)(<script\b[^>]*>)(.*?)(</script\s*>)`)
var styleBlock = regexp.MustCompile(`(?is)(<style\b[^>]*>)(.*?)(</style\s*>)`)
var scriptSrc = regexp.MustCompile(`(?i)\bsrc\s*=`)
var scriptType = regexp.MustCompile(`(?i)\btype\s*=\s*["']?([^"'\s>]+)`)

func minifyBytes(mime string, b []byte) []byte {
	var out bytes.Buffer
	if err := minifier.Minify(mime, &out, bytes.NewReader(b)); err != nil || out.Len() == 0 && len(bytes.TrimSpace(b)) > 0 {
		return b // se der erro, fica o original (nunca quebra o jogo)
	}
	return out.Bytes()
}

// minifyCode compacta .js/.css e os blocos <script>/<style> de um .html (o HTML em si nao muda)
func minifyCode(data []byte, ext string) []byte {
	switch ext {
	case ".js", ".mjs":
		return minifyBytes("application/javascript", data)
	case ".css":
		return minifyBytes("text/css", data)
	case ".html", ".htm":
		data = scriptBlock.ReplaceAllFunc(data, func(m []byte) []byte {
			p := scriptBlock.FindSubmatch(m)
			if scriptSrc.Match(p[1]) {
				return m
			}
			if t := scriptType.FindSubmatch(p[1]); t != nil {
				tt := string(bytes.ToLower(t[1]))
				if tt != "text/javascript" && tt != "module" && tt != "application/javascript" {
					return m // json, shaders (x-shader/x-fragment) etc ficam como estao
				}
			}
			body := minifyBytes("application/javascript", p[2])
			if bytes.Contains(bytes.ToLower(body), []byte("</script")) {
				body = p[2]
			}
			return append(append(append([]byte{}, p[1]...), body...), p[3]...)
		})
		data = styleBlock.ReplaceAllFunc(data, func(m []byte) []byte {
			p := styleBlock.FindSubmatch(m)
			body := minifyBytes("text/css", p[2])
			return append(append(append([]byte{}, p[1]...), body...), p[3]...)
		})
	}
	return data
}

func fnvSum(b []byte) uint64 {
	h := fnv.New64a()
	h.Write(b)
	return h.Sum64()
}

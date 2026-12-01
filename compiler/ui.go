// Menu interativo colorido do HTML2PS2
package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

var stdin = bufio.NewReader(os.Stdin)
var stdinEOF bool

// ---------------------------------------------------------------- cores

var colorOn bool

type rgb [3]int

type theme struct {
	name string
	a, b rgb // gradiente do titulo / cor principal e secundaria
	hi   rgb // destaque (numeros das opcoes)
}

var themes = []theme{
	{"Azul PS2", rgb{0, 90, 255}, rgb{90, 210, 255}, rgb{255, 214, 64}},
	{"Verde", rgb{0, 170, 70}, rgb{170, 255, 120}, rgb{255, 230, 90}},
	{"Roxo", rgb{120, 60, 230}, rgb{230, 140, 255}, rgb{120, 240, 255}},
	{"Laranja", rgb{230, 70, 0}, rgb{255, 200, 60}, rgb{120, 220, 255}},
	{"Rosa", rgb{230, 40, 120}, rgb{255, 160, 210}, rgb{140, 255, 200}},
	{"Arco-íris", rgb{255, 60, 60}, rgb{80, 120, 255}, rgb{255, 230, 80}},
	{"Clássico (sem cores)", rgb{}, rgb{}, rgb{}},
}

var th = themes[0]
var vtOK bool

func initColors(want bool) {
	vtOK = enableVT()
	colorOn = want && vtOK
}

func applyTheme(i int) {
	if i < 0 || i >= len(themes) {
		i = 0
	}
	th = themes[i]
	colorOn = vtOK && i != len(themes)-1 && os.Getenv("NO_COLOR") == "" && !noColorFlag
}

var noColorFlag bool

func fg(c rgb) string {
	if !colorOn {
		return ""
	}
	return fmt.Sprintf("\x1b[38;2;%d;%d;%dm", c[0], c[1], c[2])
}
func bg(c rgb) string {
	if !colorOn {
		return ""
	}
	return fmt.Sprintf("\x1b[48;2;%d;%d;%dm", c[0], c[1], c[2])
}
func sgr(code string) string {
	if !colorOn {
		return ""
	}
	return "\x1b[" + code + "m"
}

var (
	cOK   = rgb{80, 230, 120}
	cWarn = rgb{255, 200, 50}
	cErr  = rgb{255, 80, 80}
	cDim  = rgb{140, 140, 150}
	cTxt  = rgb{235, 235, 240}
)

func reset() string { return sgr("0") }
func bold() string  { return sgr("1") }

func col(c rgb, s string) string {
	if !colorOn {
		return s
	}
	return fg(c) + s + reset()
}
func pri(s string) string  { return col(th.a, s) }
func sec2(s string) string { return col(th.b, s) }
func hi(s string) string   { return col(th.hi, s) }
func dim(s string) string  { return col(cDim, s) }
func ok(s string) string   { return col(cOK, s) }
func warn(s string) string { return col(cWarn, s) }
func errc(s string) string { return col(cErr, s) }

func lerp(a, b rgb, t float64) rgb {
	return rgb{a[0] + int(float64(b[0]-a[0])*t), a[1] + int(float64(b[1]-a[1])*t), a[2] + int(float64(b[2]-a[2])*t)}
}

// rainbow para o tema arco-iris
func hue(t float64) rgb {
	h := t * 6
	x := func(v float64) int { return int(255 * v) }
	f := h - float64(int(h))
	switch int(h) % 6 {
	case 0:
		return rgb{255, x(f), 60}
	case 1:
		return rgb{x(1 - f), 255, 60}
	case 2:
		return rgb{60, 255, x(f)}
	case 3:
		return rgb{60, x(1 - f), 255}
	case 4:
		return rgb{x(f), 60, 255}
	}
	return rgb{255, 60, x(1 - f)}
}

func gradColor(t float64) rgb {
	if th.name == "Arco-íris" {
		return hue(t * 0.85)
	}
	return lerp(th.a, th.b, t)
}

func gradient(s string) string {
	if !colorOn {
		return s
	}
	n := utf8.RuneCountInString(s)
	var b strings.Builder
	i := 0
	for _, r := range s {
		if r != ' ' {
			b.WriteString(fg(gradColor(float64(i) / float64(max(1, n-1)))))
		}
		b.WriteRune(r)
		i++
	}
	b.WriteString(reset())
	return b.String()
}

func cls() {
	if vtOK {
		fmt.Print("\x1b[2J\x1b[3J\x1b[H")
	} else {
		fmt.Print(strings.Repeat("\n", 3))
	}
}

// ---------------------------------------------------------------- banner

var bigFont = map[rune][5]string{
	'H': {"█   █", "█   █", "█████", "█   █", "█   █"},
	'T': {"█████", "  █  ", "  █  ", "  █  ", "  █  "},
	'M': {"█   █", "██ ██", "█ █ █", "█   █", "█   █"},
	'L': {"█    ", "█    ", "█    ", "█    ", "█████"},
	'2': {"████ ", "    █", " ███ ", "█    ", "█████"},
	'P': {"████ ", "█   █", "████ ", "█    ", "█    "},
	'S': {" ████", "█    ", " ███ ", "    █", "████ "},
}

func banner() {
	cls()
	word := "HTML2PS2"
	fmt.Println()
	for row := 0; row < 5; row++ {
		var line strings.Builder
		for _, ch := range word {
			line.WriteString(bigFont[ch][row] + " ")
		}
		fmt.Println("   " + gradient(line.String()))
	}
	ps := col(rgb{60, 220, 140}, "▲") + " " + col(rgb{255, 80, 90}, "●") + " " + col(rgb{110, 160, 255}, "×") + " " + col(rgb{255, 120, 200}, "■")
	fmt.Printf("\n   %s  %s %s\n", ps, bold()+sec2("v"+version)+reset(), dim("· jogos HTML/CSS/JS viram ISO de PlayStation 2"))
	fmt.Println("   " + pri(strings.Repeat("═", 47)))
}

func section(t string) {
	fmt.Printf("\n   %s\n", bold()+sec2(strings.ToUpper(t))+reset())
}

func key(k string) string { return bold() + hi("["+k+"]") + reset() }

// ---------------------------------------------------------------- entrada

func readLine(prompt string) string {
	fmt.Print("\n   " + pri("►") + " " + prompt)
	if colorOn {
		fmt.Print(fg(cTxt))
	}
	s, err := stdin.ReadString('\n')
	fmt.Print(reset())
	if err == io.EOF && s == "" {
		stdinEOF = true
	}
	return strings.TrimSpace(s)
}

func waitEnter(msg string) {
	if stdinEOF {
		return
	}
	readLine(dim(msg))
}

type opt struct {
	label  string
	desc   string
	swatch *rgb
}

// choose mostra uma lista e devolve o indice escolhido (-1 = voltar)
func choose(title string, opts []opt, cur int) int {
	for {
		banner()
		section(title)
		fmt.Println()
		for i, o := range opts {
			mark := "  "
			if i == cur {
				mark = ok("● ")
			}
			sw := ""
			if o.swatch != nil {
				if colorOn {
					sw = fg(*o.swatch) + "██" + reset() + " "
				}
			}
			line := fmt.Sprintf("   %s %s%s%s", key(strconv.Itoa(i+1)), mark, sw, o.label)
			if o.desc != "" {
				line += "  " + dim(o.desc)
			}
			fmt.Println(line)
		}
		fmt.Printf("\n   %s voltar sem mudar\n", key("Enter"))
		s := readLine("Escolha: ")
		if s == "" || stdinEOF {
			return -1
		}
		if n, err := strconv.Atoi(s); err == nil && n >= 1 && n <= len(opts) {
			return n - 1
		}
	}
}

// ---------------------------------------------------------------- preferencias

type prefs struct {
	Theme    int      `json:"tema"`
	SaveMode int      `json:"salvar_em"` // 0 ao lado do jogo, 1 area de trabalho, 2 "ISOs PS2" junto do programa, 3 escolhida, 4 dentro da pasta do jogo
	SaveDir  string   `json:"pasta_escolhida"`
	NameMode int      `json:"nome"`
	USB      bool     `json:"usb"`
	OpenDir  bool     `json:"abrir_pasta"`
	Recent   []string `json:"recentes"`
	Perfil   string   `json:"perfil"`
}

func prefsPath() string {
	d, err := os.UserConfigDir()
	if err != nil {
		return ""
	}
	return filepath.Join(d, "HTML2PS2", "preferencias.json")
}

func loadPrefs() *prefs {
	p := &prefs{}
	if pp := prefsPath(); pp != "" {
		if b, err := os.ReadFile(pp); err == nil {
			json.Unmarshal(b, p)
		}
	}
	return p
}

func (p *prefs) save() {
	pp := prefsPath()
	if pp == "" {
		return
	}
	os.MkdirAll(filepath.Dir(pp), 0755)
	b, _ := json.MarshalIndent(p, "", "  ")
	os.WriteFile(pp, b, 0644)
}

func (p *prefs) addRecent(path string) {
	out := []string{path}
	for _, r := range p.Recent {
		if !strings.EqualFold(r, path) && len(out) < 6 {
			out = append(out, r)
		}
	}
	p.Recent = out
}

func exeDir() string {
	e, err := os.Executable()
	if err != nil {
		return "."
	}
	return filepath.Dir(e)
}

var saveModes = []opt{
	{"Ao lado da pasta do jogo", "(padrão)", nil},
	{"Área de Trabalho", "", nil},
	{"Pasta \"ISOs PS2\" junto do html2ps2.exe", "", nil},
	{"Escolher uma pasta...", "", nil},
	{"Dentro da pasta do jogo", "", nil},
}

func (p *prefs) outDir(j *job) string {
	switch p.SaveMode {
	case 1:
		return desktopDir()
	case 2:
		return filepath.Join(exeDir(), "ISOs PS2")
	case 3:
		if p.SaveDir != "" {
			return p.SaveDir
		}
	case 4:
		return j.root
	}
	return filepath.Dir(j.root)
}

var nameModes = []opt{
	{"Automático", "código fixo pelo título (SLUS_9xx.xx.Nome.iso)", nil},
	{"Código aleatório", "sorteia um código novo a cada conversão", nil},
	{"Com data e hora", "guarda versões: Nome 2026-11-30 14h05.iso", nil},
	{"Personalizado...", "você digita o nome (e o código, se quiser)", nil},
}

// ---------------------------------------------------------------- opcoes do jogo

var bgColors = []struct {
	name string
	hex  string
}{
	{"Padrão", ""},
	{"Preto", "#000000"},
	{"Branco", "#FFFFFF"},
	{"Cinza escuro", "#202020"},
	{"Azul noite", "#0B1E3F"},
	{"Azul PS2", "#003791"},
	{"Verde", "#0E3B1E"},
	{"Vermelho escuro", "#3B0B0B"},
	{"Roxo", "#2A0F45"},
}

func parseHex(s string) (rgb, bool) {
	s = strings.TrimPrefix(strings.TrimSpace(s), "#")
	if len(s) == 3 {
		s = string([]byte{s[0], s[0], s[1], s[1], s[2], s[2]})
	}
	if len(s) != 6 {
		return rgb{}, false
	}
	v, err := strconv.ParseUint(s, 16, 32)
	if err != nil {
		return rgb{}, false
	}
	return rgb{int(v >> 16), int(v >> 8 & 255), int(v & 255)}, true
}

func cfgStr(j *job, k string) string {
	switch v := j.cfg[k].(type) {
	case string:
		return v
	case bool:
		if v {
			return "true"
		}
		return "false"
	}
	return ""
}

func fundoLabel(j *job) string {
	h := cfgStr(j, "fundo")
	if h == "" {
		return "Padrão"
	}
	name := strings.ToUpper(h)
	for _, c := range bgColors {
		if strings.EqualFold(c.hex, h) {
			name = c.name + " " + dim(strings.ToUpper(h))
		}
	}
	if c, okc := parseHex(h); okc && colorOn {
		return fg(c) + "██" + reset() + " " + name
	}
	return name
}

var fpsOpts = []opt{{"Não", "L3+R3 no controle liga mesmo assim", nil}, {"Sim", "mostra o FPS no canto", nil}, {"Detalhe", "FPS, tempos, RAM, texturas, som e mensagens do console", nil}, {"Gráfico", "detalhe + gráfico do tempo de cada quadro", nil}}
var telaOpts = []opt{
	{"Automático", "(padrão)", nil},
	{"Original", "sem esticar", nil},
	{"Canvas", "o canvas do jogo ocupa a tela", nil},
	{"Preencher", "estica para 640x448", nil},
}
var telaVals = []string{"auto", "original", "canvas", "preencher"}
var webglOpts = []opt{{"Automático", "detecta pelo código", nil}, {"Sim", "força WebGL/3D", nil}, {"Não", "força canvas 2D (mais rápido)", nil}}

func fpsIdx(j *job) int {
	switch cfgStr(j, "fps") {
	case "true", "sim":
		return 1
	case "detalhe":
		return 2
	case "grafico":
		return 3
	}
	return 0
}

func telaIdx(j *job) int {
	t := cfgStr(j, "tela")
	for i, v := range telaVals {
		if v == t {
			return i
		}
	}
	return 0
}

func webglIdx(j *job) int {
	switch cfgStr(j, "webgl") {
	case "true", "sim":
		return 1
	case "false", "nao", "não":
		return 2
	}
	return 0
}

func yesNo(b bool) string {
	if b {
		return ok("Sim")
	}
	return "Não"
}

func short(p string, n int) string {
	r := []rune(p)
	if len(r) <= n {
		return p
	}
	return "…" + string(r[len(r)-n+1:])
}

// ---------------------------------------------------------------- telas

func interactive(initial string, f *cliFlags) {
	noColorFlag = f.noColor
	setConsoleTitle("HTML2PS2 " + version)
	p := loadPrefs()
	applyTheme(p.Theme)
	defer fmt.Print(reset())

	var j *job
	var lastErr string
	if initial != "" {
		var err error
		if j, err = loadGame(initial, f.title); err != nil {
			lastErr = err.Error()
			j = nil
		} else {
			p.addRecent(j.root)
			p.save()
			j.nameMode = p.NameMode % 3
		}
	}
	for {
		if stdinEOF {
			return
		}
		if j == nil {
			j = pickGame(p, f, lastErr)
			lastErr = ""
			if j == nil {
				goodbye()
				return
			}
			p.addRecent(j.root)
			p.save()
			j.nameMode = p.NameMode % 3 // "personalizado" vale so para o jogo atual
		}
		if _, okp := j.cfg["perfil"]; !okp && p.Perfil != "" {
			j.cfg["perfil"] = p.Perfil // ultimo perfil escolhido vale para os proximos jogos
		}
		switch optionsScreen(j, p) {
		case "sair":
			goodbye()
			return
		case "trocar":
			j = nil
			continue
		}
		next := runConvert(j, p)
		switch next {
		case "outro":
			j = nil
		case "sair":
			goodbye()
			return
		default: // "mesmo": volta para as opcoes do mesmo jogo
		}
	}
}

func goodbye() {
	fmt.Println("\n   " + gradient("Até mais! Bom jogo no PS2.") + "\n")
	time.Sleep(700 * time.Millisecond)
}

func pickGame(p *prefs, f *cliFlags, lastErr string) *job {
	for {
		banner()
		if lastErr != "" {
			fmt.Println("\n   " + errc("× "+lastErr))
		}
		section("Escolha o jogo")
		fmt.Println("   Arraste a " + bold() + "PASTA do jogo" + reset() + " (ou o index.html) para esta janela e aperte Enter.")
		if canPickFolder() {
			fmt.Printf("   %s  abrir uma janela para procurar a pasta\n", key("Enter"))
		}
		var rec []string
		for _, r := range p.Recent {
			if st, err := os.Stat(r); err == nil && st.IsDir() {
				rec = append(rec, r)
			}
		}
		if len(rec) > 0 {
			section("Recentes")
			for i, r := range rec {
				fmt.Printf("   %s %s  %s\n", key(strconv.Itoa(i+1)), filepath.Base(r), dim(short(r, 50)))
			}
		}
		fmt.Printf("\n   %s  mudar as cores do programa\n", key("C"))
		fmt.Printf("   %s  sair\n", key("S"))
		s := strings.Trim(readLine("Pasta do jogo: "), "\"' ")
		if stdinEOF {
			return nil
		}
		low := strings.ToLower(s)
		switch {
		case low == "s" || low == "sair":
			return nil
		case low == "c" || low == "cores":
			themeMenu(p)
			continue
		case s == "":
			if !canPickFolder() {
				lastErr = "arraste a pasta do jogo para a janela (ou digite o caminho)"
				continue
			}
			d, okp := pickFolder("Escolha a pasta do jogo (a que tem o index.html)")
			if !okp {
				continue
			}
			s = d
		}
		if n, err := strconv.Atoi(s); err == nil {
			if n < 1 || n > len(rec) {
				lastErr = "opção " + s + " não existe"
				continue
			}
			s = rec[n-1]
		}
		j, err := loadGame(s, f.title)
		if err != nil {
			lastErr = err.Error()
			continue
		}
		return j
	}
}

func themeMenu(p *prefs) {
	var o []opt
	for i, t := range themes {
		var sw *rgb
		if i < len(themes)-1 {
			c := t.a
			sw = &c
		}
		o = append(o, opt{t.name, "", sw})
	}
	if !vtOK {
		banner()
		fmt.Println("\n   " + warn("Este Windows não mostra cores no console (precisa do Windows 10 ou 11)."))
		waitEnter("Aperte Enter...")
		return
	}
	if i := choose("Cores do programa", o, p.Theme); i >= 0 {
		p.Theme = i
		applyTheme(i)
		p.save()
	}
}

func optionsScreen(j *job, p *prefs) string {
	msg := ""
	for {
		banner()
		section("Jogo")
		fmt.Printf("   %s %s\n", dim("Título:"), bold()+j.title+reset())
		fmt.Printf("   %s  %s\n", dim("Pasta:"), short(j.root, 60))
		fmt.Printf("   %s   %s", dim("HTML:"), j.htmlRel)
		if j.hasCfg {
			fmt.Print(dim("   (com ps2.json)"))
		}
		fmt.Println()

		id, name := isoName(j)
		if j.nameMode == 1 {
			name = "SLUS_9??.??." + cleanName(j.title) + ".iso"
			id = "aleatório"
		}
		dir := p.outDir(j)

		section("Onde e como salvar")
		sm := saveModes[p.SaveMode].label
		if p.SaveMode == 3 {
			sm = "Pasta escolhida"
		}
		fmt.Printf("   %s Salvar em ............ %s\n", key("1"), sm)
		fmt.Printf("       %s\n", dim(short(dir, 60)))
		fmt.Printf("   %s Nome da ISO .......... %s\n", key("2"), nameModes[j.nameMode].label)
		fmt.Printf("       %s %s\n", dim(name), dim("· código "+id))
		fmt.Printf("   %s Pasta para USB ....... %s %s\n", key("3"), yesNo(p.USB), dim("(HTML2PS2.ELF + GAME.PAK, para uLaunchELF)"))

		section("Opções do jogo")
		fmt.Printf("   %s Título ............... %s\n", key("4"), j.title)
		fmt.Printf("   %s Cor de fundo ......... %s\n", key("5"), fundoLabel(j))
		fmt.Printf("   %s Mostrar FPS .......... %s\n", key("6"), fpsOpts[fpsIdx(j)].label)
		fmt.Printf("   %s Ajuste da tela ....... %s\n", key("7"), telaOpts[telaIdx(j)].label)
		fmt.Printf("   %s WebGL / 3D ........... %s\n", key("8"), webglOpts[webglIdx(j)].label)

		section("HTML2PS2 NEXT · desempenho")
		eff := applyProfile(j.cfg)
		pf := profileOf(j.cfg)
		nCust := 0
		for _, k := range perfKeys {
			if _, okc := j.cfg[k]; okc {
				nCust++
			}
		}
		pl := bold() + profileLabels[pf] + reset() + "  " + dim(profileDesc[pf])
		fmt.Printf("   %s Perfil ............... %s\n", key("D"), pl)
		extra := ""
		if nCust > 0 {
			extra = warn(fmt.Sprintf("  (%d mudada(s) à mão)", nCust))
		}
		fmt.Printf("   %s Opções secundárias ... %s%s\n", key("O"), dim("som "+fmt.Sprint(eff["audio"])+" · imagens "+strings.Replace(fmt.Sprint(eff["texturas"]), "media", "média", 1)+" · "+fmt.Sprint(eff["fps_alvo"])+" fps"), extra)

		section("Programa")
		fmt.Printf("   %s Cores do programa .... %s\n", key("9"), gradient(th.name))
		fmt.Printf("   %s Abrir a pasta no fim . %s\n", key("A"), yesNo(p.OpenDir))
		fmt.Printf("   %s Gravar estas opções no ps2.json do jogo\n", key("G"))

		fmt.Println("\n   " + pri(strings.Repeat("─", 47)))
		fmt.Printf("   %s %s     %s trocar de jogo     %s sair\n", key("Enter"), bold()+ok("CONVERTER")+reset(), key("T"), key("S"))
		if msg != "" {
			fmt.Println("\n   " + msg)
			msg = ""
		}
		s := strings.ToLower(readLine("Opção: "))
		if stdinEOF {
			return "sair"
		}
		switch s {
		case "", "c", "converter":
			return "converter"
		case "t":
			return "trocar"
		case "s", "sair":
			return "sair"
		case "1":
			if i := choose("Salvar a ISO em", saveModes, p.SaveMode); i >= 0 {
				if i == 3 {
					d := ""
					if canPickFolder() {
						banner()
						fmt.Println("\n   " + dim("Abrindo a janela para escolher a pasta..."))
						d, _ = pickFolder("Onde salvar a ISO?")
					}
					if d == "" {
						banner()
						section("Escolher pasta")
						fmt.Println("   Arraste a pasta para esta janela ou digite o caminho.")
						d = strings.Trim(readLine("Pasta: "), "\"' ")
					}
					if d == "" {
						break
					}
					if err := os.MkdirAll(d, 0755); err != nil {
						msg = errc("Não consegui usar essa pasta: " + err.Error())
						break
					}
					p.SaveDir = d
				}
				p.SaveMode = i
				p.save()
			}
		case "2":
			if i := choose("Nome da ISO", nameModes, j.nameMode); i >= 0 {
				if i == 3 {
					banner()
					section("Nome personalizado")
					def := cleanName(j.title)
					fmt.Println("   Digite o nome do arquivo (sem .iso). " + dim("Enter = "+def))
					n := readLine("Nome: ")
					if n == "" {
						n = def
					}
					j.custName = n
					fmt.Println("\n   Código do jogo no formato " + hi("SLUS_123.45") + " (o OPL usa para capas e configurações).")
					fmt.Println("   " + dim("Enter = automático ("+autoID(j)+")   R = aleatório"))
					c := strings.ToUpper(readLine("Código: "))
					switch {
					case c == "R":
						j.custID = randomID()
					case idRe.MatchString(c):
						j.custID = c
					default:
						if c != "" {
							msg = warn("Código inválido; usando o automático.")
						}
						j.custID = ""
					}
				}
				j.nameMode = i
				p.NameMode = i
				p.save()
			}
		case "3":
			p.USB = !p.USB
			p.save()
		case "4":
			banner()
			section("Título do jogo")
			fmt.Println("   Atual: " + bold() + j.title + reset() + "   " + dim("(Enter = manter)"))
			if t := readLine("Novo título: "); t != "" {
				j.title = t
			}
		case "5":
			var o []opt
			cur := 0
			for i, c := range bgColors {
				var sw *rgb
				if c.hex != "" {
					v, _ := parseHex(c.hex)
					sw = &v
				}
				if strings.EqualFold(c.hex, cfgStr(j, "fundo")) {
					cur = i
				}
				o = append(o, opt{c.name, strings.ToUpper(c.hex), sw})
			}
			o = append(o, opt{"Outra cor...", "digitar #RRGGBB", nil})
			i := choose("Cor de fundo do jogo", o, cur)
			if i < 0 {
				break
			}
			if i == len(bgColors) {
				banner()
				section("Outra cor")
				fmt.Println("   Digite a cor em hexadecimal, ex.: " + hi("#1A2B3C"))
				h := readLine("Cor: ")
				if _, okc := parseHex(h); !okc {
					if h != "" {
						msg = warn("Cor inválida.")
					}
					break
				}
				j.cfg["fundo"] = "#" + strings.ToUpper(strings.TrimPrefix(h, "#"))
			} else if bgColors[i].hex == "" {
				delete(j.cfg, "fundo")
			} else {
				j.cfg["fundo"] = bgColors[i].hex
			}
		case "6":
			switch choose("Mostrar FPS", fpsOpts, fpsIdx(j)) {
			case 0:
				delete(j.cfg, "fps")
			case 1:
				j.cfg["fps"] = true
			case 2:
				j.cfg["fps"] = "detalhe"
			case 3:
				j.cfg["fps"] = "grafico"
			}
		case "7":
			if i := choose("Ajuste da tela", telaOpts, telaIdx(j)); i == 0 {
				delete(j.cfg, "tela")
			} else if i > 0 {
				j.cfg["tela"] = telaVals[i]
			}
		case "8":
			switch choose("WebGL / 3D", webglOpts, webglIdx(j)) {
			case 0:
				delete(j.cfg, "webgl")
			case 1:
				j.cfg["webgl"] = true
			case 2:
				j.cfg["webgl"] = false
			}
		case "d":
			var o []opt
			for _, n := range profileNames {
				o = append(o, opt{profileLabels[n], profileDesc[n], nil})
			}
			cur := 1
			for i, n := range profileNames {
				if n == profileOf(j.cfg) {
					cur = i
				}
			}
			if i := choose("Perfil de desempenho", o, cur); i >= 0 {
				j.cfg["perfil"] = profileNames[i]
				for _, k := range perfKeys {
					delete(j.cfg, k) // o perfil novo vale inteiro
				}
				p.Perfil = profileNames[i]
				p.save()
			}
		case "o":
			perfScreen(j)
		case "9":
			themeMenu(p)
		case "a":
			p.OpenDir = !p.OpenDir
			p.save()
		case "g":
			if err := writePs2JSON(j); err != nil {
				msg = errc("Não consegui gravar: " + err.Error())
			} else {
				j.hasCfg = true
				msg = ok("√ Opções gravadas em " + filepath.Join(j.root, "ps2.json"))
			}
		}
	}
}

// perfScreen: opcoes secundarias para deixar o jogo mais leve
func perfScreen(j *job) {
	for {
		banner()
		pf := profileOf(j.cfg)
		section("Opções secundárias · perfil " + profileLabels[pf])
		fmt.Println("   " + dim("Cada opção começa com o valor do perfil; mude só o que quiser."))
		fmt.Println()
		eff := applyProfile(j.cfg)
		for i, k := range perfKeys {
			mark := ""
			if _, okc := j.cfg[k]; okc {
				mark = warn(" *")
			}
			dots := strings.Repeat(".", max(2, 27-len([]rune(perfLabels[k]))))
			fmt.Printf("   %s %s %s %s%s\n", key(strconv.Itoa(i+1)), perfLabels[k], dim(dots), perfValueLabel(k, eff[k]), mark)
		}
		fmt.Printf("\n   %s voltar todas para o perfil     %s voltar\n", key("P"), key("Enter"))
		fmt.Println("   " + dim("* = mudada à mão (fica gravada no ps2.json com a opção G)"))
		s := strings.ToLower(readLine("Opção: "))
		if s == "" || stdinEOF {
			return
		}
		if s == "p" {
			for _, k := range perfKeys {
				delete(j.cfg, k)
			}
			continue
		}
		n, err := strconv.Atoi(s)
		if err != nil || n < 1 || n > len(perfKeys) {
			continue
		}
		k := perfKeys[n-1]
		var o []opt
		cur := 0
		for i, v := range perfChoices[k] {
			d := ""
			if fmt.Sprint(profiles[pf][k]) == fmt.Sprint(v) {
				d = "(do perfil)"
			}
			if fmt.Sprint(eff[k]) == fmt.Sprint(v) {
				cur = i
			}
			o = append(o, opt{perfValueLabel(k, v), d, nil})
		}
		if i := choose(perfLabels[k], o, cur); i >= 0 {
			v := perfChoices[k][i]
			if fmt.Sprint(profiles[pf][k]) == fmt.Sprint(v) {
				delete(j.cfg, k)
			} else {
				j.cfg[k] = v
			}
		}
	}
}

func writePs2JSON(j *job) error {
	path := filepath.Join(j.root, "ps2.json")
	cur := map[string]any{}
	if b, err := os.ReadFile(path); err == nil {
		json.Unmarshal(b, &cur)
	}
	for _, k := range append([]string{"fundo", "fps", "tela", "webgl", "perfil"}, perfKeys...) {
		if v, okv := j.cfg[k]; okv {
			cur[k] = v
		} else {
			delete(cur, k)
		}
	}
	cur["titulo"] = j.title
	if j.nameMode == 3 && idRe.MatchString(j.custID) {
		cur["id"] = j.custID
	}
	b, _ := json.MarshalIndent(cur, "", "  ")
	return os.WriteFile(path, append(b, '\n'), 0644)
}

func progressBar(done, total int) string {
	const w = 30
	if total <= 0 {
		total = 1
	}
	n := done * w / total
	var b strings.Builder
	for i := 0; i < w; i++ {
		if i < n {
			if colorOn {
				b.WriteString(fg(gradColor(float64(i)/w)) + "█")
			} else {
				b.WriteString("#")
			}
		} else {
			b.WriteString(dim("░"))
		}
	}
	return b.String() + reset() + fmt.Sprintf(" %3d%%", done*100/total)
}

func countFiles(root string) int {
	n := 0
	filepath.Walk(root, func(p string, info os.FileInfo, err error) error {
		if err == nil && !info.IsDir() {
			n++
		}
		return nil
	})
	return n
}

func runConvert(j *job, p *prefs) string {
	banner()
	section("Convertendo " + j.title)
	j.outPath = ""
	j.outDir = p.outDir(j)
	j.usbDir = ""
	if p.USB {
		j.usbDir = "auto"
	}
	total := countFiles(j.root)
	done := 0
	var msgs []string
	fmt.Println()
	j.log = func(s string) {
		done++
		if done > total {
			total = done
		}
		if vtOK {
			lbl := strings.TrimSpace(s)
			if f := strings.Fields(lbl); len(f) >= 2 && (f[0] == "arquivo" || f[0] == "imagem") {
				lbl = f[1]
			}
			fmt.Printf("\r   %s %s\x1b[K", progressBar(done, total), dim(short(lbl, 40)))
		}
		msgs = append(msgs, s)
	}
	var stats *Stats
	j.printSt = func(s *Stats) { stats = s }
	res, err := convert(j, func(path string) string {
		fmt.Println()
		fmt.Println("\n   " + warn("Já existe um arquivo com esse nome:"))
		fmt.Println("   " + short(path, 64))
		fmt.Printf("\n   %s substituir    %s salvar como \"%s\"    %s cancelar\n", key("1"), key("2"), filepath.Base(nextFree(path)), key("3"))
		for {
			switch readLine("Escolha: ") {
			case "1":
				return path
			case "2", "":
				return nextFree(path)
			case "3":
				return ""
			}
			if stdinEOF {
				return ""
			}
		}
	})
	if vtOK {
		fmt.Printf("\r   %s\x1b[K\n", progressBar(1, 1))
	}
	if stats != nil {
		fmt.Printf("\n   %s arquivos  ·  %s imagens  ·  %s sons  ·  %s ignorados  ·  pacote de %s\n",
			bold()+strconv.Itoa(stats.Files)+reset(), bold()+strconv.Itoa(stats.Images)+reset(), bold()+strconv.Itoa(stats.Sounds)+reset(),
			bold()+strconv.Itoa(stats.Skipped)+reset(), bold()+fmt.Sprintf("%.1f MB", float64(stats.Bytes)/1048576)+reset())
		if len(stats.Warnings) > 0 {
			fmt.Println("\n   " + warn("Avisos:"))
			for _, w := range stats.Warnings {
				fmt.Println("   " + warn("•") + " " + w)
			}
		}
		if stats.Bytes > 12<<20 && stats.Bytes <= 20<<20 {
			fmt.Println("   " + warn("• Pacote grande: pode faltar memória no PS2. Tente imagens menores."))
		}
	}
	if !vtOK && len(msgs) > 0 {
		fmt.Println()
		for _, m := range msgs {
			fmt.Println("   " + m)
		}
	}
	if err != nil {
		if errors.Is(err, errCanceled) {
			fmt.Println("\n   " + warn("Conversão cancelada."))
		} else {
			fmt.Println("\n   " + errc("× ERRO: "+err.Error()))
		}
		fmt.Println()
		fmt.Printf("   %s voltar às opções    %s escolher outro jogo    %s sair\n", key("1"), key("2"), key("3"))
		for {
			switch strings.ToLower(readLine("Escolha: ")) {
			case "1", "":
				return "mesmo"
			case "2":
				return "outro"
			case "3", "s":
				return "sair"
			}
			if stdinEOF {
				return "sair"
			}
		}
	}

	fmt.Println()
	fmt.Println("   " + ok("╔══════════════════════════════════════════════╗"))
	fmt.Println("   " + ok("║") + bold() + ok("   √ PRONTO! A ISO foi criada.                ") + reset() + ok("║"))
	fmt.Println("   " + ok("╚══════════════════════════════════════════════╝"))
	fmt.Printf("   %s %s\n", dim("Arquivo:"), bold()+filepath.Base(res.iso)+reset())
	fmt.Printf("   %s   %s\n", dim("Pasta:"), filepath.Dir(res.iso))
	fmt.Printf("   %s %s  ·  %s  ·  %s\n", dim("Tamanho:"), fmt.Sprintf("%.1f MB", float64(res.size)/1048576), dim("código "+res.id), dim(fmt.Sprintf("%.1f s", res.dur.Seconds())))
	if res.usb != "" {
		fmt.Printf("   %s     %s\n", dim("USB:"), res.usb)
	}
	fmt.Println("\n   " + dim("PCSX2: arraste a .iso para o PCSX2  ·  PS2 com OPL: copie para a pasta CD do pendrive/HD"))
	if p.OpenDir {
		openFolder(res.iso)
	}
	for {
		fmt.Println()
		fmt.Printf("   %s Converter OUTRO jogo\n", key("1"))
		fmt.Printf("   %s Converter este jogo de novo %s\n", key("2"), dim("(mudar opções)"))
		fmt.Printf("   %s Abrir a pasta da ISO\n", key("3"))
		fmt.Printf("   %s Sair\n", key("4"))
		switch strings.ToLower(readLine("O que fazer agora? ")) {
		case "1", "o":
			return "outro"
		case "2", "m":
			return "mesmo"
		case "3", "a":
			openFolder(res.iso)
			fmt.Println("   " + ok("Pasta aberta."))
		case "4", "s", "sair":
			return "sair"
		}
		if stdinEOF {
			return "sair"
		}
	}
}

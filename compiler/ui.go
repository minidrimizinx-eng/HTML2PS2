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
	name    string
	a, b    rgb // gradiente do titulo / cor principal e secundaria
	hi      rgb // destaque (numeros das opcoes)
	rainbow bool
}

var themes = []theme{
	{"Azul PS2", rgb{0, 90, 255}, rgb{90, 210, 255}, rgb{255, 214, 64}, false},
	{"Verde", rgb{0, 170, 70}, rgb{170, 255, 120}, rgb{255, 230, 90}, false},
	{"Roxo", rgb{120, 60, 230}, rgb{230, 140, 255}, rgb{120, 240, 255}, false},
	{"Laranja", rgb{230, 70, 0}, rgb{255, 200, 60}, rgb{120, 220, 255}, false},
	{"Rosa", rgb{230, 40, 120}, rgb{255, 160, 210}, rgb{140, 255, 200}, false},
	{"Arco-íris", rgb{255, 60, 60}, rgb{80, 120, 255}, rgb{255, 230, 80}, true},
	{"Clássico (sem cores)", rgb{}, rgb{}, rgb{}, false},
}

var th = themes[0]
var thIdx int
var vtOK bool

// initUIText refaz os textos das listas no idioma atual (chamada quando o idioma muda)
func initUIText() {
	names := [][2]string{{"PS2 Blue", "Azul PS2"}, {"Green", "Verde"}, {"Purple", "Roxo"}, {"Orange", "Laranja"}, {"Pink", "Rosa"},
		{"Rainbow", "Arco-íris"}, {"Classic (no colors)", "Clássico (sem cores)"}}
	for i := range themes {
		themes[i].name = T(names[i][0], names[i][1])
	}
	th = themes[thIdx]
	saveModes = []opt{
		{T("Next to the game folder", "Ao lado da pasta do jogo"), T("(default)", "(padrão)"), nil},
		{T("Desktop", "Área de Trabalho"), "", nil},
		{T("\"ISOs PS2\" folder next to html2ps2.exe", "Pasta \"ISOs PS2\" junto do html2ps2.exe"), "", nil},
		{T("Choose a folder...", "Escolher uma pasta..."), "", nil},
		{T("Inside the game folder", "Dentro da pasta do jogo"), "", nil},
	}
	nameModes = []opt{
		{T("Automatic", "Automático"), T("fixed code from the title (SLUS_9xx.xx.Name.iso)", "código fixo pelo título (SLUS_9xx.xx.Nome.iso)"), nil},
		{T("Random code", "Código aleatório"), T("draws a new code on every conversion", "sorteia um código novo a cada conversão"), nil},
		{T("With date and time", "Com data e hora"), T("keeps versions: Name 2026-11-30 14h05.iso", "guarda versões: Nome 2026-11-30 14h05.iso"), nil},
		{T("Custom...", "Personalizado..."), T("you type the name (and the code, if you want)", "você digita o nome (e o código, se quiser)"), nil},
	}
	bgNames := [][2]string{{"Default", "Padrão"}, {"Black", "Preto"}, {"White", "Branco"}, {"Dark gray", "Cinza escuro"}, {"Night blue", "Azul noite"},
		{"PS2 Blue", "Azul PS2"}, {"Green", "Verde"}, {"Dark red", "Vermelho escuro"}, {"Purple", "Roxo"}}
	for i := range bgColors {
		bgColors[i].name = T(bgNames[i][0], bgNames[i][1])
	}
	fpsOpts = []opt{{T("No", "Não"), T("L3+R3 on the controller turns it on anyway", "L3+R3 no controle liga mesmo assim"), nil},
		{T("Yes", "Sim"), T("shows the FPS in the corner", "mostra o FPS no canto"), nil},
		{T("Detailed", "Detalhe"), T("FPS, timings, RAM, textures, sound and console messages", "FPS, tempos, RAM, texturas, som e mensagens do console"), nil},
		{T("Graph", "Gráfico"), T("detailed + a graph of each frame's time", "detalhe + gráfico do tempo de cada quadro"), nil}}
	telaOpts = []opt{
		{T("Automatic", "Automático"), T("(default)", "(padrão)"), nil},
		{T("Original", "Original"), T("no stretching", "sem esticar"), nil},
		{"Canvas", T("the game canvas fills the screen", "o canvas do jogo ocupa a tela"), nil},
		{T("Fill", "Preencher"), T("stretches to 640x448", "estica para 640x448"), nil},
	}
	webglOpts = []opt{{T("Automatic", "Automático"), T("detected from the code", "detecta pelo código"), nil},
		{T("Yes", "Sim"), T("forces WebGL/3D", "força WebGL/3D"), nil},
		{T("No", "Não"), T("forces 2D canvas (faster)", "força canvas 2D (mais rápido)"), nil}}
}

func init() { initUIText() }

// applyLang troca o idioma e refaz todos os textos
func applyLang(l string) {
	lang = l
	initLabels()
	initUIText()
}

func initColors(want bool) {
	vtOK = enableVT()
	colorOn = want && vtOK
}

func applyTheme(i int) {
	if i < 0 || i >= len(themes) {
		i = 0
	}
	thIdx = i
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
	if th.rainbow {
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
	fmt.Printf("\n   %s  %s %s\n", ps, bold()+sec2("v"+version)+reset(), dim(T("· HTML/CSS/JS games become PlayStation 2 ISOs", "· jogos HTML/CSS/JS viram ISO de PlayStation 2")))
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
		fmt.Printf("\n   %s %s\n", key("Enter"), T("go back without changing", "voltar sem mudar"))
		s := readLine(T("Choose: ", "Escolha: "))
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
	Lang     string   `json:"idioma"` // "en" (padrao) ou "pt"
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

var saveModes []opt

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

var nameModes []opt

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
		return bgColors[0].name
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

var fpsOpts, telaOpts, webglOpts []opt
var telaVals = []string{"auto", "original", "canvas", "preencher"}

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

// shortVal: valor curto de uma opcao para a linha de resumo
func shortVal(k string, v any) string {
	s := fmt.Sprint(v)
	en := map[string]string{"desligado": "off", "baixa": "low", "normal": "normal", "alta": "high", "media": "medium"}
	pt := map[string]string{"media": "média"}
	if lang == "pt" {
		if x, okx := pt[s]; okx {
			return x
		}
		return s
	}
	if x, okx := en[s]; okx {
		return x
	}
	return s
}

func yesNo(b bool) string {
	if b {
		return ok(T("Yes", "Sim"))
	}
	return T("No", "Não")
}

// row: "[k] Rotulo ........... valor" com os pontos alinhados em qualquer idioma
func row(k, label, value string) {
	dots := strings.Repeat(".", max(2, 24-utf8.RuneCountInString(label)))
	fmt.Printf("   %s %s %s %s\n", key(k), label, dots, value)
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
	initUIText()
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
	fmt.Println("\n   " + gradient(T("See you! Have fun on the PS2.", "Até mais! Bom jogo no PS2.")) + "\n")
	time.Sleep(700 * time.Millisecond)
}

func pickGame(p *prefs, f *cliFlags, lastErr string) *job {
	for {
		banner()
		if lastErr != "" {
			fmt.Println("\n   " + errc("× "+lastErr))
		}
		section(T("Choose the game", "Escolha o jogo"))
		fmt.Println("   " + T("Drag the ", "Arraste a ") + bold() + T("game FOLDER", "PASTA do jogo") + reset() + T(" (or its index.html) into this window and press Enter.", " (ou o index.html) para esta janela e aperte Enter."))
		if canPickFolder() {
			fmt.Printf("   %s  %s\n", key("Enter"), T("open a window to browse for the folder", "abrir uma janela para procurar a pasta"))
		}
		var rec []string
		for _, r := range p.Recent {
			if st, err := os.Stat(r); err == nil && st.IsDir() {
				rec = append(rec, r)
			}
		}
		if len(rec) > 0 {
			section(T("Recent", "Recentes"))
			for i, r := range rec {
				fmt.Printf("   %s %s  %s\n", key(strconv.Itoa(i+1)), filepath.Base(r), dim(short(r, 50)))
			}
		}
		fmt.Printf("\n   %s  %s\n", key("L"), "Language / Idioma "+dim("("+langName(lang)+")"))
		fmt.Printf("   %s  %s\n", key("C"), T("change the program colors", "mudar as cores do programa"))
		fmt.Printf("   %s  %s\n", key(T("Q", "S")), T("exit", "sair"))
		s := strings.Trim(readLine(T("Game folder: ", "Pasta do jogo: ")), "\"' ")
		if stdinEOF {
			return nil
		}
		low := strings.ToLower(s)
		switch {
		case low == "s" || low == "sair" || low == "q" || low == "quit" || low == "exit":
			return nil
		case low == "l" || low == "lang" || low == "idioma" || low == "language":
			langMenu(p)
			continue
		case low == "c" || low == "cores" || low == "colors":
			themeMenu(p)
			continue
		case s == "":
			if !canPickFolder() {
				lastErr = T("drag the game folder into the window (or type its path)", "arraste a pasta do jogo para a janela (ou digite o caminho)")
				continue
			}
			d, okp := pickFolder(T("Choose the game folder (the one with index.html)", "Escolha a pasta do jogo (a que tem o index.html)"))
			if !okp {
				continue
			}
			s = d
		}
		if n, err := strconv.Atoi(s); err == nil {
			if n < 1 || n > len(rec) {
				lastErr = T("option "+s+" does not exist", "opção "+s+" não existe")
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

// langMenu: escolher o idioma do programa (fica salvo)
func langMenu(p *prefs) {
	o := []opt{{"English (US)", "", nil}, {"Português (Brasil)", "", nil}}
	cur := 0
	if lang == "pt" {
		cur = 1
	}
	if i := choose("Language / Idioma", o, cur); i >= 0 {
		l := []string{"en", "pt"}[i]
		applyLang(l)
		p.Lang = l
		p.save()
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
		fmt.Println("\n   " + warn(T("This Windows version cannot show colors in the console (needs Windows 10 or 11).", "Este Windows não mostra cores no console (precisa do Windows 10 ou 11).")))
		waitEnter(T("Press Enter...", "Aperte Enter..."))
		return
	}
	if i := choose(T("Program colors", "Cores do programa"), o, p.Theme); i >= 0 {
		p.Theme = i
		applyTheme(i)
		p.save()
	}
}

func optionsScreen(j *job, p *prefs) string {
	msg := ""
	for {
		banner()
		section(T("Game", "Jogo"))
		lw := func(s string) string { return dim(s + strings.Repeat(" ", max(0, 8-utf8.RuneCountInString(s)))) }
		fmt.Printf("   %s%s\n", lw(T("Title:", "Título:")), bold()+j.title+reset())
		fmt.Printf("   %s%s\n", lw(T("Folder:", "Pasta:")), short(j.root, 60))
		fmt.Printf("   %s%s", lw("HTML:"), j.htmlRel)
		if j.hasCfg {
			fmt.Print(dim(T("   (with ps2.json)", "   (com ps2.json)")))
		}
		fmt.Println()

		id, name := isoName(j)
		if j.nameMode == 1 {
			name = "SLUS_9??.??." + cleanName(j.title) + ".iso"
			id = T("random", "aleatório")
		}
		dir := p.outDir(j)

		section(T("Where and how to save", "Onde e como salvar"))
		sm := saveModes[p.SaveMode].label
		if p.SaveMode == 3 {
			sm = T("Chosen folder", "Pasta escolhida")
		}
		row("1", T("Save to", "Salvar em"), sm)
		fmt.Printf("       %s\n", dim(short(dir, 60)))
		row("2", T("ISO name", "Nome da ISO"), nameModes[j.nameMode].label)
		fmt.Printf("       %s %s\n", dim(name), dim(T("· code ", "· código ")+id))
		row("3", T("USB folder", "Pasta para USB"), yesNo(p.USB)+" "+dim(T("(HTML2PS2.ELF + GAME.PAK, for uLaunchELF)", "(HTML2PS2.ELF + GAME.PAK, para uLaunchELF)")))

		section(T("Game options", "Opções do jogo"))
		row("4", T("Title", "Título"), j.title)
		row("5", T("Background color", "Cor de fundo"), fundoLabel(j))
		row("6", T("Show FPS", "Mostrar FPS"), fpsOpts[fpsIdx(j)].label)
		row("7", T("Screen fit", "Ajuste da tela"), telaOpts[telaIdx(j)].label)
		row("8", "WebGL / 3D", webglOpts[webglIdx(j)].label)

		section(T("HTML2PS2 NEXT · performance", "HTML2PS2 NEXT · desempenho"))
		eff := applyProfile(j.cfg)
		pf := profileOf(j.cfg)
		nCust := 0
		for _, k := range perfKeys {
			if _, okc := j.cfg[k]; okc {
				nCust++
			}
		}
		pl := bold() + profileLabels[pf] + reset() + "  " + dim(profileDesc[pf])
		row("D", T("Profile", "Perfil"), pl)
		extra := ""
		if nCust > 0 {
			extra = warn(fmt.Sprintf(T("  (%d changed by hand)", "  (%d mudada(s) à mão)"), nCust))
		}
		row("O", T("Secondary options", "Opções secundárias"), dim(T("sound ", "som ")+shortVal("audio", eff["audio"])+T(" · images ", " · imagens ")+shortVal("texturas", eff["texturas"])+" · "+fmt.Sprint(eff["fps_alvo"])+" fps")+extra)

		section(T("Program", "Programa"))
		row("L", "Language / Idioma", langName(lang))
		row("9", T("Program colors", "Cores do programa"), gradient(th.name))
		row("A", T("Open folder when done", "Abrir a pasta no fim"), yesNo(p.OpenDir))
		fmt.Printf("   %s %s\n", key("G"), T("Save these options to the game's ps2.json", "Gravar estas opções no ps2.json do jogo"))

		fmt.Println("\n   " + pri(strings.Repeat("─", 47)))
		fmt.Printf("   %s %s     %s %s     %s %s\n", key("Enter"), bold()+ok(T("CONVERT", "CONVERTER"))+reset(), key("T"), T("change game", "trocar de jogo"), key(T("Q", "S")), T("exit", "sair"))
		if msg != "" {
			fmt.Println("\n   " + msg)
			msg = ""
		}
		s := strings.ToLower(readLine(T("Option: ", "Opção: ")))
		if stdinEOF {
			return "sair"
		}
		switch s {
		case "", "c", "converter", "convert":
			return "converter"
		case "t":
			return "trocar"
		case "s", "sair", "q", "quit", "exit":
			return "sair"
		case "l":
			langMenu(p)
		case "1":
			if i := choose(T("Save the ISO to", "Salvar a ISO em"), saveModes, p.SaveMode); i >= 0 {
				if i == 3 {
					d := ""
					if canPickFolder() {
						banner()
						fmt.Println("\n   " + dim(T("Opening the window to choose the folder...", "Abrindo a janela para escolher a pasta...")))
						d, _ = pickFolder(T("Where should the ISO be saved?", "Onde salvar a ISO?"))
					}
					if d == "" {
						banner()
						section(T("Choose folder", "Escolher pasta"))
						fmt.Println("   " + T("Drag the folder into this window or type its path.", "Arraste a pasta para esta janela ou digite o caminho."))
						d = strings.Trim(readLine(T("Folder: ", "Pasta: ")), "\"' ")
					}
					if d == "" {
						break
					}
					if err := os.MkdirAll(d, 0755); err != nil {
						msg = errc(T("Could not use that folder: ", "Não consegui usar essa pasta: ") + err.Error())
						break
					}
					p.SaveDir = d
				}
				p.SaveMode = i
				p.save()
			}
		case "2":
			if i := choose(T("ISO name", "Nome da ISO"), nameModes, j.nameMode); i >= 0 {
				if i == 3 {
					banner()
					section(T("Custom name", "Nome personalizado"))
					def := cleanName(j.title)
					fmt.Println("   " + T("Type the file name (without .iso). ", "Digite o nome do arquivo (sem .iso). ") + dim("Enter = "+def))
					n := readLine(T("Name: ", "Nome: "))
					if n == "" {
						n = def
					}
					j.custName = n
					fmt.Println("\n   " + T("Game code in the format ", "Código do jogo no formato ") + hi("SLUS_123.45") + T(" (OPL uses it for covers and settings).", " (o OPL usa para capas e configurações)."))
					fmt.Println("   " + dim(T("Enter = automatic (", "Enter = automático (")+autoID(j)+T(")   R = random", ")   R = aleatório")))
					c := strings.ToUpper(readLine(T("Code: ", "Código: ")))
					switch {
					case c == "R":
						j.custID = randomID()
					case idRe.MatchString(c):
						j.custID = c
					default:
						if c != "" {
							msg = warn(T("Invalid code; using the automatic one.", "Código inválido; usando o automático."))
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
			section(T("Game title", "Título do jogo"))
			fmt.Println("   " + T("Current: ", "Atual: ") + bold() + j.title + reset() + "   " + dim(T("(Enter = keep)", "(Enter = manter)")))
			if t := readLine(T("New title: ", "Novo título: ")); t != "" {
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
			o = append(o, opt{T("Other color...", "Outra cor..."), T("type #RRGGBB", "digitar #RRGGBB"), nil})
			i := choose(T("Game background color", "Cor de fundo do jogo"), o, cur)
			if i < 0 {
				break
			}
			if i == len(bgColors) {
				banner()
				section(T("Other color", "Outra cor"))
				fmt.Println("   " + T("Type the color in hexadecimal, e.g. ", "Digite a cor em hexadecimal, ex.: ") + hi("#1A2B3C"))
				h := readLine(T("Color: ", "Cor: "))
				if _, okc := parseHex(h); !okc {
					if h != "" {
						msg = warn(T("Invalid color.", "Cor inválida."))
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
			switch choose(T("Show FPS", "Mostrar FPS"), fpsOpts, fpsIdx(j)) {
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
			if i := choose(T("Screen fit", "Ajuste da tela"), telaOpts, telaIdx(j)); i == 0 {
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
			if i := choose(T("Performance profile", "Perfil de desempenho"), o, cur); i >= 0 {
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
				msg = errc(T("Could not save: ", "Não consegui gravar: ") + err.Error())
			} else {
				j.hasCfg = true
				msg = ok(T("√ Options saved to ", "√ Opções gravadas em ") + filepath.Join(j.root, "ps2.json"))
			}
		}
	}
}

// perfScreen: opcoes secundarias para deixar o jogo mais leve
func perfScreen(j *job) {
	for {
		banner()
		pf := profileOf(j.cfg)
		section(T("Secondary options · profile ", "Opções secundárias · perfil ") + profileLabels[pf])
		fmt.Println("   " + dim(T("Each option starts with the profile's value; change only what you want.", "Cada opção começa com o valor do perfil; mude só o que quiser.")))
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
		fmt.Printf("\n   %s %s     %s %s\n", key("P"), T("reset all to the profile", "voltar todas para o perfil"), key("Enter"), T("back", "voltar"))
		fmt.Println("   " + dim(T("* = changed by hand (saved to ps2.json with option G)", "* = mudada à mão (fica gravada no ps2.json com a opção G)")))
		s := strings.ToLower(readLine(T("Option: ", "Opção: ")))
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
				d = T("(profile default)", "(do perfil)")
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
	section(T("Converting ", "Convertendo ") + j.title)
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
			if f := strings.Fields(lbl); len(f) >= 2 && (f[0] == "arquivo" || f[0] == "imagem" || f[0] == "file" || f[0] == "image") {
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
		fmt.Println("\n   " + warn(T("A file with this name already exists:", "Já existe um arquivo com esse nome:")))
		fmt.Println("   " + short(path, 64))
		fmt.Printf("\n   %s %s    %s %s \"%s\"    %s %s\n", key("1"), T("replace", "substituir"), key("2"), T("save as", "salvar como"), filepath.Base(nextFree(path)), key("3"), T("cancel", "cancelar"))
		for {
			switch readLine(T("Choose: ", "Escolha: ")) {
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
		fmt.Printf(T("\n   %s files  ·  %s images  ·  %s sounds  ·  %s skipped  ·  %s package\n", "\n   %s arquivos  ·  %s imagens  ·  %s sons  ·  %s ignorados  ·  pacote de %s\n"),
			bold()+strconv.Itoa(stats.Files)+reset(), bold()+strconv.Itoa(stats.Images)+reset(), bold()+strconv.Itoa(stats.Sounds)+reset(),
			bold()+strconv.Itoa(stats.Skipped)+reset(), bold()+fmt.Sprintf("%.1f MB", float64(stats.Bytes)/1048576)+reset())
		if len(stats.Warnings) > 0 {
			fmt.Println("\n   " + warn(T("Warnings:", "Avisos:")))
			for _, w := range stats.Warnings {
				fmt.Println("   " + warn("•") + " " + w)
			}
		}
		if stats.Bytes > 12<<20 && stats.Bytes <= 20<<20 {
			fmt.Println("   " + warn(T("• Large package: the PS2 may run out of memory. Try smaller images.", "• Pacote grande: pode faltar memória no PS2. Tente imagens menores.")))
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
			fmt.Println("\n   " + warn(T("Conversion canceled.", "Conversão cancelada.")))
		} else {
			fmt.Println("\n   " + errc(T("× ERROR: ", "× ERRO: ")+err.Error()))
		}
		fmt.Println()
		fmt.Printf("   %s %s    %s %s    %s %s\n", key("1"), T("back to options", "voltar às opções"), key("2"), T("choose another game", "escolher outro jogo"), key("3"), T("exit", "sair"))
		for {
			switch strings.ToLower(readLine(T("Choose: ", "Escolha: "))) {
			case "1", "":
				return "mesmo"
			case "2":
				return "outro"
			case "3", "s", "q":
				return "sair"
			}
			if stdinEOF {
				return "sair"
			}
		}
	}

	fmt.Println()
	fmt.Println("   " + ok("╔══════════════════════════════════════════════╗"))
	fmt.Println("   " + ok("║") + bold() + ok(T("   √ DONE! The ISO was created.               ", "   √ PRONTO! A ISO foi criada.                ")) + reset() + ok("║"))
	fmt.Println("   " + ok("╚══════════════════════════════════════════════╝"))
	fmt.Printf("   %s %s\n", dim(T("File:   ", "Arquivo:")), bold()+filepath.Base(res.iso)+reset())
	fmt.Printf("   %s %s\n", dim(T("Folder: ", "Pasta:  ")), filepath.Dir(res.iso))
	fmt.Printf("   %s %s  ·  %s  ·  %s\n", dim(T("Size:   ", "Tamanho:")), fmt.Sprintf("%.1f MB", float64(res.size)/1048576), dim(T("code ", "código ")+res.id), dim(fmt.Sprintf("%.1f s", res.dur.Seconds())))
	if res.usb != "" {
		fmt.Printf("   %s %s\n", dim("USB:    "), res.usb)
	}
	fmt.Println("\n   " + dim(T("PCSX2: drag the .iso onto PCSX2  ·  PS2 with OPL: copy it to the CD folder of the USB drive/HDD", "PCSX2: arraste a .iso para o PCSX2  ·  PS2 com OPL: copie para a pasta CD do pendrive/HD")))
	if p.OpenDir {
		openFolder(res.iso)
	}
	for {
		fmt.Println()
		fmt.Printf("   %s %s\n", key("1"), T("Convert ANOTHER game", "Converter OUTRO jogo"))
		fmt.Printf("   %s %s %s\n", key("2"), T("Convert this game again", "Converter este jogo de novo"), dim(T("(change options)", "(mudar opções)")))
		fmt.Printf("   %s %s\n", key("3"), T("Open the ISO folder", "Abrir a pasta da ISO"))
		fmt.Printf("   %s %s\n", key("4"), T("Exit", "Sair"))
		switch strings.ToLower(readLine(T("What now? ", "O que fazer agora? "))) {
		case "1", "o":
			return "outro"
		case "2", "m":
			return "mesmo"
		case "3", "a":
			openFolder(res.iso)
			fmt.Println("   " + ok(T("Folder opened.", "Pasta aberta.")))
		case "4", "s", "sair", "q", "exit":
			return "sair"
		}
		if stdinEOF {
			return "sair"
		}
	}
}

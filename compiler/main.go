// HTML2PS2 - compila jogos feitos em HTML + CSS + JavaScript para uma .iso de PlayStation 2
package main

import (
	_ "embed"
	"encoding/json"
	"flag"
	"fmt"
	"hash/crc32"
	"html"
	mrand "math/rand"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"
)

//go:embed runtime.elf
var runtimeELF []byte

const version = "2.2 NEXT"

func pause() {
	if runtime.GOOS == "windows" && os.Getenv("PROMPT") == "" {
		fmt.Print(T("\nPress Enter to close...", "\nAperte Enter para fechar..."))
		stdin.ReadString('\n')
	}
}

func fail(msg string, a ...any) {
	fmt.Printf("\n"+T("ERROR: ", "ERRO: ")+msg+"\n", a...)
	pause()
	os.Exit(1)
}

var badName = regexp.MustCompile(`[^A-Za-z0-9 _\-]+`)

type cliFlags struct {
	out, title, pakOnly, folderOut string
	perfil, audio, lang            string
	quiet, menu, direct, noColor   bool
}

func main() {
	var f cliFlags
	// nomes em portugues (antigos) e em ingles valem os dois
	flag.StringVar(&f.out, "o", "", "")
	flag.StringVar(&f.title, "titulo", "", "")
	flag.StringVar(&f.title, "title", "", "")
	flag.StringVar(&f.pakOnly, "pak", "", "")
	flag.StringVar(&f.folderOut, "pasta", "", "")
	flag.StringVar(&f.folderOut, "folder", "", "")
	flag.StringVar(&f.perfil, "perfil", "", "")
	flag.StringVar(&f.perfil, "profile", "", "")
	flag.StringVar(&f.audio, "audio", "", "")
	flag.StringVar(&f.lang, "lang", "", "")
	flag.StringVar(&f.lang, "idioma", "", "")
	flag.BoolVar(&f.quiet, "q", false, "")
	flag.BoolVar(&f.menu, "menu", false, "")
	flag.BoolVar(&f.direct, "direto", false, "")
	flag.BoolVar(&f.direct, "direct", false, "")
	flag.BoolVar(&f.noColor, "sem-cor", false, "")
	flag.BoolVar(&f.noColor, "no-color", false, "")
	flag.Usage = usage
	// permite flags depois do caminho
	args := os.Args[1:]
	var pos []string
	var fl []string
	boolFlag := map[string]bool{}
	for _, n := range []string{"q", "menu", "direto", "direct", "sem-cor", "no-color"} {
		boolFlag["-"+n] = true
		boolFlag["--"+n] = true
	}
	for i := 0; i < len(args); i++ {
		a := args[i]
		if strings.HasPrefix(a, "-") && len(a) > 1 {
			fl = append(fl, a)
			if !strings.Contains(a, "=") && !boolFlag[a] && i+1 < len(args) {
				fl = append(fl, args[i+1])
				i++
			}
		} else {
			pos = append(pos, a)
		}
	}
	flag.CommandLine.Parse(fl)
	pickLang(f.lang, loadPrefs())
	f.perfil = normValue("perfil", f.perfil)
	f.audio = normValue("audio", f.audio)

	initColors(!f.noColor && os.Getenv("NO_COLOR") == "")
	in := ""
	if len(pos) > 0 {
		in = strings.Trim(pos[0], "\"' ")
	}
	// menu: sem argumentos, arrastando a pasta no .exe (Explorer) ou com -menu
	if !f.direct && f.pakOnly == "" && f.out == "" && (f.menu || in == "" || launchedByExplorer()) {
		interactive(in, &f)
		return
	}
	runDirect(in, &f)
}

func usage() {
	fmt.Println(T("usage: html2ps2 <game-folder | index.html> [-o game.iso] [-title \"My Game\"]",
		"uso: html2ps2 <pasta-do-jogo | index.html> [-o jogo.iso] [-titulo \"Meu Jogo\"]"))
	fmt.Println(T("With no arguments (or double-clicking / dragging the folder onto html2ps2.exe) the menu opens.",
		"Sem argumentos (ou dando dois cliques / arrastando a pasta no html2ps2.exe) abre o menu."))
	fmt.Println()
	rows := [][3]string{
		{"-o FILE.iso", "output .iso file (default: next to the game folder)", "arquivo .iso de saida (padrao: ao lado da pasta do jogo)"},
		{"-title / -titulo T", "game name (default: <title> of the HTML or folder name)", "nome do jogo (padrao: <title> do HTML ou nome da pasta)"},
		{"-profile / -perfil P", "performance: quality | balanced | light | ultralight", "desempenho: qualidade | equilibrado | leve | ultraleve"},
		{"-audio A", "sound: off | low | normal | high", "som: desligado | baixa | normal | alta"},
		{"-folder / -pasta DIR", "also create a folder with HTML2PS2.ELF + GAME.PAK (USB/uLaunchELF)", "tambem gera uma pasta com HTML2PS2.ELF + GAME.PAK (USB/uLaunchELF)"},
		{"-pak FILE", "only create GAME.PAK at this path (for testing)", "gera so o GAME.PAK neste caminho (para testes)"},
		{"-lang en|pt", "program language: en = English (default), pt = Portugues", "idioma do programa: en = English (padrao), pt = Portugues"},
		{"-direct / -direto", "convert right away, without the menu", "converte direto, sem menu"},
		{"-menu", "open the interactive menu even with arguments", "abre o menu interativo mesmo com argumentos"},
		{"-q", "fewer messages", "menos mensagens"},
		{"-no-color / -sem-cor", "turn colors off", "desliga as cores"},
	}
	for _, r := range rows {
		fmt.Printf("  %-22s %s\n", r[0], T(r[1], r[2]))
	}
}

// runDirect: modo linha de comando (o mesmo de antes)
func runDirect(in string, f *cliFlags) {
	fmt.Printf("HTML2PS2 %s - "+T("turns HTML/CSS/JS games into PlayStation 2 .iso files", "transforma jogos HTML/CSS/JS em .iso de PlayStation 2")+"\n\n", version)
	if in == "" {
		flag.Usage()
		pause()
		os.Exit(2)
	}
	j, err := loadGame(in, f.title)
	if err != nil {
		fail("%v", err)
	}
	if j.hasCfg {
		fmt.Println(T("Using settings from ps2.json", "Usando configuracoes de ps2.json"))
	}
	if f.perfil != "" {
		j.cfg["perfil"] = f.perfil
		for _, k := range perfKeys {
			delete(j.cfg, k)
		}
	}
	if f.audio != "" {
		j.cfg["audio"] = f.audio
	}
	fmt.Printf(T("Game:   %s\nFolder: %s\nHTML:   %s\n\n", "Jogo:  %s\nPasta: %s\nHTML:  %s\n\n"), j.title, j.root, j.htmlRel)
	j.log = func(s string) {
		if !f.quiet {
			fmt.Println(s)
		}
	}
	fmt.Println(T("Packing files...", "Empacotando arquivos..."))
	if f.pakOnly != "" {
		pak, stats, err := BuildPak(j.root, filepath.ToSlash(j.htmlRel), j.cfg, j.title, j.log)
		if err != nil {
			fail("%v", err)
		}
		printStats(stats)
		if err := checkSize(stats); err != nil {
			fail("%v", err)
		}
		if err := os.WriteFile(f.pakOnly, pak, 0644); err != nil {
			fail("%v", err)
		}
		fmt.Println(T("GAME.PAK saved to", "GAME.PAK salvo em"), f.pakOnly)
		return
	}
	j.outPath = f.out
	j.usbDir = f.folderOut
	res, err := convert(j, nil)
	if err != nil {
		fail("%v", err)
	}
	if res.usb != "" {
		fmt.Println(T("USB folder created at", "Pasta para USB gerada em"), res.usb)
	}
	fmt.Printf(T("\nDONE! (%s)\nISO created: %s (%.1f MB)\n", "\nPRONTO! (%s)\nISO gerada: %s (%.1f MB)\n"), time.Now().Format("15:04:05"), res.iso, float64(res.size)/1048576)
	fmt.Println(T("\n- PCSX2: System > Start ISO (or drag the .iso onto PCSX2)", "\n- PCSX2: Sistema > Iniciar ISO (ou arraste a .iso para o PCSX2)"))
	fmt.Println(T("- PS2 with OPL: copy the .iso to the CD folder of your USB drive/HDD", "- PS2 com OPL: copie a .iso para a pasta CD do seu pendrive/HD"))
	pause()
}

func printStats(stats *Stats) {
	fmt.Printf(T("\n%d files, %d images, %d sounds, %d skipped - %.1f MB package\n", "\n%d arquivos, %d imagens, %d sons, %d ignorados - pacote de %.1f MB\n"), stats.Files, stats.Images, stats.Sounds, stats.Skipped, float64(stats.Bytes)/1048576)
	if stats.Deduped > 0 {
		fmt.Printf(T("%d duplicate file(s) stored only once\n", "%d arquivo(s) repetido(s) guardado(s) uma vez so\n"), stats.Deduped)
	}
	if len(stats.Warnings) > 0 {
		fmt.Println(T("\nWarnings:", "\nAvisos:"))
		for _, w := range stats.Warnings {
			fmt.Println("  - " + w)
		}
	}
	if stats.Bytes > 12<<20 && stats.Bytes <= 20<<20 {
		fmt.Println(T("  - WARNING: large package; the PS2 may run out of memory. Try smaller images.", "  - ATENCAO: pacote grande; pode faltar memoria no PS2. Tente imagens menores."))
	}
}

func checkSize(stats *Stats) error {
	if stats.Bytes > 20<<20 {
		return fmt.Errorf(T("the game is %.1f MB; the PS2 only has 32 MB of RAM. Make the images smaller (limit ~20 MB).", "o jogo ficou com %.1f MB; o PS2 so tem 32 MB de RAM. Diminua as imagens (limite ~20 MB)."), float64(stats.Bytes)/1048576)
	}
	return nil
}

// job: um jogo carregado e as escolhas para gerar a ISO
type job struct {
	root, htmlRel string
	cfg           map[string]any
	hasCfg        bool
	title         string

	outPath  string // caminho completo (linha de comando -o)
	outDir   string // pasta onde salvar (menu)
	nameMode int    // 0 automatico, 1 codigo aleatorio, 2 com data e hora, 3 personalizado
	custName string
	custID   string
	usbDir   string // "" = nao gera; "auto" = ao lado da ISO

	log     func(string)
	printSt func(*Stats)
}

type result struct {
	iso   string
	size  int
	id    string
	usb   string
	stats *Stats
	dur   time.Duration
}

var idRe = regexp.MustCompile(`^[A-Z]{4}_\d{3}\.\d{2}$`)

// loadGame acha o HTML, le o ps2.json e descobre o titulo
func loadGame(in, titleFlag string) (*job, error) {
	st, err := os.Stat(in)
	if err != nil {
		return nil, fmt.Errorf(T("could not find %q", "nao encontrei %q"), in)
	}
	root := in
	htmlRel := ""
	if !st.IsDir() {
		if e := strings.ToLower(filepath.Ext(in)); e != ".html" && e != ".htm" {
			return nil, fmt.Errorf(T("%s is not a folder or an .html file", "%s nao e uma pasta nem um arquivo .html"), filepath.Base(in))
		}
		root = filepath.Dir(in)
		htmlRel = filepath.Base(in)
	}
	root, _ = filepath.Abs(root)
	j := &job{root: root, cfg: map[string]any{}}
	if b, err := os.ReadFile(filepath.Join(root, "ps2.json")); err == nil {
		if err := json.Unmarshal(b, &j.cfg); err != nil {
			return nil, fmt.Errorf(T("invalid ps2.json: %v", "ps2.json invalido: %v"), err)
		}
		j.hasCfg = true
		normalizeCfg(j.cfg)
	}
	if htmlRel == "" {
		if h, ok := j.cfg["html"].(string); ok && h != "" {
			htmlRel = h
		} else if _, err := os.Stat(filepath.Join(root, "index.html")); err == nil {
			htmlRel = "index.html"
		} else {
			m, _ := filepath.Glob(filepath.Join(root, "*.htm*"))
			if len(m) == 0 {
				return nil, fmt.Errorf(T("the folder %s has no index.html (or any other .html file)", "a pasta %s nao tem index.html (nem outro arquivo .html)"), root)
			}
			htmlRel = filepath.Base(m[0])
		}
	}
	j.htmlRel = htmlRel
	htmlBytes, err := os.ReadFile(filepath.Join(root, htmlRel))
	if err != nil {
		return nil, fmt.Errorf(T("could not read %s", "nao consegui ler %s"), htmlRel)
	}
	t := titleFlag
	if t == "" {
		if v, ok := j.cfg["titulo"].(string); ok {
			t = v
		}
	}
	if t == "" {
		if m := regexp.MustCompile(`(?is)<title[^>]*>(.*?)</title>`).FindSubmatch(htmlBytes); m != nil {
			t = strings.TrimSpace(html.UnescapeString(string(m[1])))
		}
	}
	if t == "" {
		t = filepath.Base(root)
	}
	j.title = t
	return j, nil
}

// autoID: codigo estilo SLUS_9xx.xx (unico por titulo, para o OPL)
func autoID(j *job) string {
	if v, ok := j.cfg["id"].(string); ok && idRe.MatchString(v) {
		return v
	}
	h := crc32.ChecksumIEEE([]byte(j.title)) % 10000
	return fmt.Sprintf("SLUS_9%02d.%02d", h/100, h%100)
}

func randomID() string {
	h := mrand.Intn(10000)
	return fmt.Sprintf("SLUS_9%02d.%02d", h/100, h%100)
}

func cleanName(s string) string {
	c := strings.TrimSpace(badName.ReplaceAllString(semAcento(s), ""))
	if c == "" {
		c = T("GAME", "JOGO")
	}
	if len(c) > 32 {
		c = strings.TrimSpace(c[:32])
	}
	return c
}

// isoName decide o codigo e o nome do arquivo conforme o modo escolhido
func isoName(j *job) (id, name string) {
	id = autoID(j)
	clean := cleanName(j.title)
	switch j.nameMode {
	case 1:
		id = randomID()
	case 2:
		clean += " " + time.Now().Format("2006-01-02 15h04")
	case 3:
		if idRe.MatchString(j.custID) {
			id = j.custID
		}
		if c := strings.TrimSpace(j.custName); c != "" {
			n := strings.TrimSuffix(strings.TrimSuffix(c, ".iso"), ".ISO")
			n = strings.Map(func(r rune) rune {
				if strings.ContainsRune(`<>:"/\|?*`, r) || r < 32 {
					return -1
				}
				return r
			}, n)
			if n = strings.TrimSpace(n); n != "" {
				return id, n + ".iso"
			}
		}
	}
	return id, id + "." + clean + ".iso"
}

// convert empacota o jogo e grava a ISO. ask (opcional) decide o que fazer se o arquivo ja existir:
// devolve o caminho final ou "" para cancelar.
func convert(j *job, ask func(path string) string) (*result, error) {
	t0 := time.Now()
	if j.log == nil {
		j.log = func(string) {}
	}
	pak, stats, err := BuildPak(j.root, filepath.ToSlash(j.htmlRel), j.cfg, j.title, j.log)
	if err != nil {
		return nil, err
	}
	if j.printSt != nil {
		j.printSt(stats)
	} else {
		printStats(stats)
	}
	if err := checkSize(stats); err != nil {
		return nil, err
	}
	if alt := os.Getenv("H2P_RUNTIME"); alt != "" { // testes: usa outro runtime.elf
		if b, err := os.ReadFile(alt); err == nil {
			runtimeELF = b
		}
	}
	if len(runtimeELF) < 1024 {
		return nil, fmt.Errorf(T("this html2ps2 was built without the PS2 runtime (runtime.elf)", "este html2ps2 foi compilado sem o runtime do PS2 (runtime.elf)"))
	}
	id, name := isoName(j)
	vmode := "NTSC"
	if v, ok := j.cfg["video"].(string); ok && strings.EqualFold(v, "PAL") {
		vmode = "PAL"
	}
	cnf := fmt.Sprintf("BOOT2 = cdrom0:\\%s;1\r\nVER = 1.00\r\nVMODE = %s\r\n", id, vmode)
	iso := BuildISO("HTML2PS2", []isoFile{
		{"SYSTEM.CNF", []byte(cnf)},
		{id, runtimeELF},
		{"GAME.PAK", pak},
	})
	outPath := j.outPath
	if outPath == "" {
		dir := j.outDir
		if dir == "" {
			dir = filepath.Dir(j.root)
		}
		if err := os.MkdirAll(dir, 0755); err != nil {
			return nil, fmt.Errorf(T("could not create the folder %s: %v", "nao consegui criar a pasta %s: %v"), dir, err)
		}
		outPath = filepath.Join(dir, name)
	}
	if ask != nil {
		if _, err := os.Stat(outPath); err == nil {
			outPath = ask(outPath)
			if outPath == "" {
				return nil, errCanceled
			}
		}
	}
	if err := os.WriteFile(outPath, iso, 0644); err != nil {
		return nil, fmt.Errorf(T("could not save the ISO: %v", "nao consegui salvar a ISO: %v"), err)
	}
	abs, _ := filepath.Abs(outPath)
	res := &result{iso: abs, size: len(iso), id: id, stats: stats}
	if j.usbDir != "" {
		u := j.usbDir
		if u == "auto" {
			u = strings.TrimSuffix(abs, filepath.Ext(abs)) + " (USB)"
		}
		os.MkdirAll(u, 0755)
		os.WriteFile(filepath.Join(u, "HTML2PS2.ELF"), runtimeELF, 0644)
		os.WriteFile(filepath.Join(u, "GAME.PAK"), pak, 0644)
		res.usb = u
	}
	res.dur = time.Since(t0)
	return res, nil
}

var errCanceled = fmt.Errorf("cancelado")

// nextFree: "jogo.iso" -> "jogo (2).iso", "jogo (3).iso"...
func nextFree(p string) string {
	ext := filepath.Ext(p)
	base := strings.TrimSuffix(p, ext)
	for i := 2; ; i++ {
		c := fmt.Sprintf("%s (%d)%s", base, i, ext)
		if _, err := os.Stat(c); err != nil {
			return c
		}
	}
}

// semAcento troca letras acentuadas pela versao sem acento (Canção -> Cancao)
func semAcento(s string) string {
	r := strings.NewReplacer(
		"á", "a", "à", "a", "â", "a", "ã", "a", "ä", "a", "Á", "A", "À", "A", "Â", "A", "Ã", "A", "Ä", "A",
		"é", "e", "è", "e", "ê", "e", "ë", "e", "É", "E", "È", "E", "Ê", "E", "Ë", "E",
		"í", "i", "ì", "i", "î", "i", "ï", "i", "Í", "I", "Ì", "I", "Î", "I", "Ï", "I",
		"ó", "o", "ò", "o", "ô", "o", "õ", "o", "ö", "o", "Ó", "O", "Ò", "O", "Ô", "O", "Õ", "O", "Ö", "O",
		"ú", "u", "ù", "u", "û", "u", "ü", "u", "Ú", "U", "Ù", "U", "Û", "U", "Ü", "U",
		"ç", "c", "Ç", "C", "ñ", "n", "Ñ", "N")
	return r.Replace(s)
}

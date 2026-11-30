// HTML2PS2 - compila jogos feitos em HTML + CSS + JavaScript para uma .iso de PlayStation 2
package main

import (
	"bufio"
	_ "embed"
	"encoding/json"
	"flag"
	"fmt"
	"hash/crc32"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"
)

//go:embed runtime.elf
var runtimeELF []byte

const version = "1.2.1"

func pause() {
	if runtime.GOOS == "windows" && os.Getenv("PROMPT") == "" {
		fmt.Print("\nAperte Enter para fechar...")
		bufio.NewReader(os.Stdin).ReadString('\n')
	}
}

func fail(msg string, a ...any) {
	fmt.Printf("\nERRO: "+msg+"\n", a...)
	pause()
	os.Exit(1)
}

var badName = regexp.MustCompile(`[^A-Za-z0-9 _\-]+`)

func main() {
	out := flag.String("o", "", "arquivo .iso de saida (padrao: ao lado da pasta do jogo)")
	title := flag.String("titulo", "", "nome do jogo (padrao: <title> do HTML ou nome da pasta)")
	pakOnly := flag.String("pak", "", "gera so o GAME.PAK neste caminho (para testes)")
	folderOut := flag.String("pasta", "", "tambem gera uma pasta com HTML2PS2.ELF + GAME.PAK (para rodar pelo USB/uLaunchELF)")
	quiet := flag.Bool("q", false, "menos mensagens")
	flag.Usage = func() {
		fmt.Println("uso: html2ps2 <pasta-do-jogo | index.html> [-o jogo.iso] [-titulo \"Meu Jogo\"]")
		fmt.Println("Voce tambem pode arrastar a pasta do jogo para cima do html2ps2.exe.")
		flag.PrintDefaults()
	}
	// permite flags depois do caminho
	args := os.Args[1:]
	var pos []string
	var fl []string
	for i := 0; i < len(args); i++ {
		a := args[i]
		if strings.HasPrefix(a, "-") && len(a) > 1 {
			fl = append(fl, a)
			if !strings.Contains(a, "=") && a != "-q" && i+1 < len(args) {
				fl = append(fl, args[i+1])
				i++
			}
		} else {
			pos = append(pos, a)
		}
	}
	flag.CommandLine.Parse(fl)

	fmt.Printf("HTML2PS2 %s - transforma jogos HTML/CSS/JS em .iso de PlayStation 2\n\n", version)
	in := ""
	if len(pos) > 0 {
		in = pos[0]
	} else {
		fmt.Print("Arraste a PASTA do jogo (com o index.html) para esta janela e aperte Enter:\n> ")
		line, _ := bufio.NewReader(os.Stdin).ReadString('\n')
		in = strings.TrimSpace(line)
	}
	in = strings.Trim(in, "\"' ")
	if in == "" {
		flag.Usage()
		pause()
		os.Exit(2)
	}
	st, err := os.Stat(in)
	if err != nil {
		fail("nao encontrei %q", in)
	}
	root := in
	htmlRel := ""
	if !st.IsDir() {
		root = filepath.Dir(in)
		htmlRel = filepath.Base(in)
	}
	root, _ = filepath.Abs(root)

	// configuracao opcional
	cfg := map[string]any{}
	if b, err := os.ReadFile(filepath.Join(root, "ps2.json")); err == nil {
		if err := json.Unmarshal(b, &cfg); err != nil {
			fail("ps2.json invalido: %v", err)
		}
		fmt.Println("Usando configuracoes de ps2.json")
	}
	if htmlRel == "" {
		if h, ok := cfg["html"].(string); ok && h != "" {
			htmlRel = h
		} else if _, err := os.Stat(filepath.Join(root, "index.html")); err == nil {
			htmlRel = "index.html"
		} else {
			m, _ := filepath.Glob(filepath.Join(root, "*.htm*"))
			if len(m) == 0 {
				fail("a pasta %s nao tem index.html (nem outro arquivo .html)", root)
			}
			htmlRel = filepath.Base(m[0])
		}
	}
	htmlBytes, err := os.ReadFile(filepath.Join(root, htmlRel))
	if err != nil {
		fail("nao consegui ler %s", htmlRel)
	}
	t := *title
	if t == "" {
		if v, ok := cfg["titulo"].(string); ok {
			t = v
		}
	}
	if t == "" {
		if m := regexp.MustCompile(`(?is)<title[^>]*>(.*?)</title>`).FindSubmatch(htmlBytes); m != nil {
			t = strings.TrimSpace(string(m[1]))
		}
	}
	if t == "" {
		t = filepath.Base(root)
	}
	fmt.Printf("Jogo:  %s\nPasta: %s\nHTML:  %s\n\n", t, root, htmlRel)

	logf := func(s string) {
		if !*quiet {
			fmt.Println(s)
		}
	}
	fmt.Println("Empacotando arquivos...")
	pak, stats, err := BuildPak(root, filepath.ToSlash(htmlRel), cfg, t, logf)
	if err != nil {
		fail("%v", err)
	}
	fmt.Printf("\n%d arquivos, %d imagens, %d ignorados - pacote de %.1f MB\n", stats.Files, stats.Images, stats.Skipped, float64(stats.Bytes)/1048576)
	if len(stats.Warnings) > 0 {
		fmt.Println("\nAvisos:")
		for _, w := range stats.Warnings {
			fmt.Println("  - " + w)
		}
	}
	if stats.Bytes > 20<<20 {
		fail("o jogo ficou com %.1f MB; o PS2 so tem 32 MB de RAM. Diminua as imagens (limite ~20 MB).", float64(stats.Bytes)/1048576)
	} else if stats.Bytes > 12<<20 {
		fmt.Println("  - ATENCAO: pacote grande; pode faltar memoria no PS2. Tente imagens menores.")
	}
	if *pakOnly != "" {
		if err := os.WriteFile(*pakOnly, pak, 0644); err != nil {
			fail("%v", err)
		}
		fmt.Println("GAME.PAK salvo em", *pakOnly)
		return
	}
	if alt := os.Getenv("H2P_RUNTIME"); alt != "" { // testes: usa outro runtime.elf
		if b, err := os.ReadFile(alt); err == nil {
			runtimeELF = b
		}
	}
	if len(runtimeELF) < 1024 {
		fail("este html2ps2 foi compilado sem o runtime do PS2 (runtime.elf)")
	}

	// ID estilo SLUS_9xx.xx (unico por titulo, para o OPL)
	id := ""
	if v, ok := cfg["id"].(string); ok && regexp.MustCompile(`^[A-Z]{4}_\d{3}\.\d{2}$`).MatchString(v) {
		id = v
	} else {
		h := crc32.ChecksumIEEE([]byte(t)) % 10000
		id = fmt.Sprintf("SLUS_9%02d.%02d", h/100, h%100)
	}
	vmode := "NTSC"
	if v, ok := cfg["video"].(string); ok && strings.EqualFold(v, "PAL") {
		vmode = "PAL"
	}
	cnf := fmt.Sprintf("BOOT2 = cdrom0:\\%s;1\r\nVER = 1.00\r\nVMODE = %s\r\n", id, vmode)
	iso := BuildISO("HTML2PS2", []isoFile{
		{"SYSTEM.CNF", []byte(cnf)},
		{id, runtimeELF},
		{"GAME.PAK", pak},
	})
	outPath := *out
	if outPath == "" {
		clean := strings.TrimSpace(badName.ReplaceAllString(semAcento(t), ""))
		if clean == "" {
			clean = "JOGO"
		}
		if len(clean) > 32 {
			clean = clean[:32]
		}
		outPath = filepath.Join(filepath.Dir(root), id+"."+clean+".iso")
	}
	if err := os.WriteFile(outPath, iso, 0644); err != nil {
		fail("nao consegui salvar a ISO: %v", err)
	}
	if *folderOut != "" {
		os.MkdirAll(*folderOut, 0755)
		os.WriteFile(filepath.Join(*folderOut, "HTML2PS2.ELF"), runtimeELF, 0644)
		os.WriteFile(filepath.Join(*folderOut, "GAME.PAK"), pak, 0644)
		fmt.Println("Pasta para USB gerada em", *folderOut)
	}
	abs, _ := filepath.Abs(outPath)
	fmt.Printf("\nPRONTO! (%s)\nISO gerada: %s (%.1f MB)\n", time.Now().Format("15:04:05"), abs, float64(len(iso))/1048576)
	fmt.Println("\n- PCSX2: Sistema > Iniciar ISO (ou arraste a .iso para o PCSX2)")
	fmt.Println("- PS2 com OPL: copie a .iso para a pasta CD do seu pendrive/HD")
	pause()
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

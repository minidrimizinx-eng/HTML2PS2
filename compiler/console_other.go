//go:build !windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
)

func enableVT() bool {
	if fi, err := os.Stdout.Stat(); err == nil && fi.Mode()&os.ModeCharDevice != 0 {
		return os.Getenv("TERM") != "dumb"
	}
	return false
}

func setConsoleTitle(t string) {
	if colorOn {
		os.Stdout.WriteString("\x1b]0;" + t + "\x07")
	}
}

func desktopDir() string {
	home, _ := os.UserHomeDir()
	for _, n := range []string{"Desktop", "Área de Trabalho", "Área de trabalho"} {
		if st, err := os.Stat(filepath.Join(home, n)); err == nil && st.IsDir() {
			return filepath.Join(home, n)
		}
	}
	return filepath.Join(home, "Desktop")
}

func pickFolder(title string) (string, bool) {
	if p, err := exec.LookPath("zenity"); err == nil {
		out, err := exec.Command(p, "--file-selection", "--directory", "--title="+title).Output()
		if err == nil {
			s := string(out)
			for len(s) > 0 && (s[len(s)-1] == '\n' || s[len(s)-1] == '\r') {
				s = s[:len(s)-1]
			}
			return s, s != ""
		}
	}
	return "", false
}

func canPickFolder() bool {
	_, err := exec.LookPath("zenity")
	return err == nil && os.Getenv("DISPLAY") != ""
}

func openFolder(file string) {
	exec.Command("xdg-open", filepath.Dir(file)).Start()
}

func launchedByExplorer() bool { return false }

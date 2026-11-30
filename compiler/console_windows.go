//go:build windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

var (
	kernel32          = syscall.NewLazyDLL("kernel32.dll")
	procGetMode       = kernel32.NewProc("GetConsoleMode")
	procSetMode       = kernel32.NewProc("SetConsoleMode")
	procSetTitle      = kernel32.NewProc("SetConsoleTitleW")
	shell32           = syscall.NewLazyDLL("shell32.dll")
	ole32             = syscall.NewLazyDLL("ole32.dll")
	procKnownFolder   = shell32.NewProc("SHGetKnownFolderPath")
	procCoTaskMemFree = ole32.NewProc("CoTaskMemFree")
)

// enableVT liga as cores ANSI no console do Windows 10/11. Retorna false no Windows 7/8.
func enableVT() bool {
	h, err := syscall.GetStdHandle(syscall.STD_OUTPUT_HANDLE)
	if err != nil {
		return false
	}
	var mode uint32
	if r, _, _ := procGetMode.Call(uintptr(h), uintptr(unsafe.Pointer(&mode))); r == 0 {
		return false
	}
	const vt = 0x0004 // ENABLE_VIRTUAL_TERMINAL_PROCESSING
	if r, _, _ := procSetMode.Call(uintptr(h), uintptr(mode|vt)); r == 0 {
		return false
	}
	return true
}

func setConsoleTitle(t string) {
	p, err := syscall.UTF16PtrFromString(t)
	if err == nil {
		procSetTitle.Call(uintptr(unsafe.Pointer(p)))
	}
}

type winGUID struct {
	d1     uint32
	d2, d3 uint16
	d4     [8]byte
}

// desktopDir acha a Area de Trabalho de verdade (inclusive quando o OneDrive a moveu)
func desktopDir() string {
	g := winGUID{0xB4BFCC3A, 0xDB2C, 0x424C, [8]byte{0xB0, 0x29, 0x7F, 0xE9, 0x9A, 0x87, 0xC6, 0x41}}
	var p *uint16
	if procKnownFolder.Find() == nil {
		r, _, _ := procKnownFolder.Call(uintptr(unsafe.Pointer(&g)), 0, 0, uintptr(unsafe.Pointer(&p)))
		if r == 0 && p != nil {
			n := 0
			for *(*uint16)(unsafe.Add(unsafe.Pointer(p), n*2)) != 0 {
				n++
			}
			s := syscall.UTF16ToString(unsafe.Slice(p, n))
			procCoTaskMemFree.Call(uintptr(unsafe.Pointer(p)))
			if s != "" {
				return s
			}
		}
	}
	home, _ := os.UserHomeDir()
	return filepath.Join(home, "Desktop")
}

// pickFolder abre a janela do Windows para escolher uma pasta
func pickFolder(title string) (string, bool) {
	ps := `[Console]::OutputEncoding=[Text.Encoding]::UTF8;` +
		`Add-Type -AssemblyName System.Windows.Forms;` +
		`$f=New-Object System.Windows.Forms.FolderBrowserDialog;` +
		`$f.Description='` + strings.ReplaceAll(title, "'", "''") + `';` +
		`$f.ShowNewFolderButton=$true;` +
		`$w=New-Object System.Windows.Forms.Form -Property @{TopMost=$true};` +
		`if($f.ShowDialog($w) -eq 'OK'){$f.SelectedPath}`
	out, err := exec.Command("powershell", "-NoProfile", "-STA", "-Command", ps).Output()
	if err != nil {
		return "", false
	}
	s := strings.TrimSpace(strings.TrimPrefix(string(out), "\ufeff"))
	return s, s != ""
}

func canPickFolder() bool { return true }

// openFolder abre o Explorer com a ISO selecionada
func openFolder(file string) {
	exec.Command("explorer", "/select,", file).Start()
}

func launchedByExplorer() bool { return os.Getenv("PROMPT") == "" }

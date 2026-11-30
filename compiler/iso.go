package main

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"sort"
	"strings"
	"time"
)

type isoFile struct {
	name string // ex: "SYSTEM.CNF"
	data []byte
}

const sec = 2048

func both32(b []byte, v uint32) {
	binary.LittleEndian.PutUint32(b, v)
	binary.BigEndian.PutUint32(b[4:], v)
}
func both16(b []byte, v uint16) {
	binary.LittleEndian.PutUint16(b, v)
	binary.BigEndian.PutUint16(b[2:], v)
}
func padStr(b []byte, s string) {
	for i := range b {
		b[i] = ' '
	}
	copy(b, s)
}
func recDate(b []byte, t time.Time) {
	b[0] = byte(t.Year() - 1900)
	b[1] = byte(t.Month())
	b[2] = byte(t.Day())
	b[3] = byte(t.Hour())
	b[4] = byte(t.Minute())
	b[5] = byte(t.Second())
	b[6] = 0
}
func volDate(b []byte, t time.Time) {
	copy(b, fmt.Sprintf("%04d%02d%02d%02d%02d%02d00", t.Year(), t.Month(), t.Day(), t.Hour(), t.Minute(), t.Second()))
	b[16] = 0
}
func dirRecord(id []byte, extent, size uint32, isDir bool, t time.Time) []byte {
	l := 33 + len(id)
	if l%2 == 1 {
		l++
	}
	r := make([]byte, l)
	r[0] = byte(l)
	both32(r[2:], extent)
	both32(r[10:], size)
	recDate(r[18:], t)
	if isDir {
		r[25] = 2
	}
	both16(r[28:], 1)
	r[32] = byte(len(id))
	copy(r[33:], id)
	return r
}

// BuildISO gera uma imagem ISO 9660 (nivel 1) com os arquivos na raiz
func BuildISO(volID string, files []isoFile) []byte {
	t := time.Now().UTC()
	sort.Slice(files, func(i, j int) bool { return files[i].name < files[j].name })
	const pvdSec, termSec, lptSec, mptSec, rootSec = 16, 17, 18, 19, 20
	next := uint32(rootSec + 1)
	ext := make([]uint32, len(files))
	for i, f := range files {
		ext[i] = next
		next += uint32((len(f.data) + sec - 1) / sec)
		if len(f.data) == 0 {
			next++
		}
	}
	total := next
	if total < 300 { // OPL/PCSX2 nao gostam de imagens minusculas
		total = 300
	}
	img := make([]byte, int(total)*sec)

	// diretorio raiz
	var root bytes.Buffer
	root.Write(dirRecord([]byte{0}, rootSec, sec, true, t))
	root.Write(dirRecord([]byte{1}, rootSec, sec, true, t))
	for i, f := range files {
		root.Write(dirRecord([]byte(f.name+";1"), ext[i], uint32(len(f.data)), false, t))
	}
	copy(img[rootSec*sec:], root.Bytes())

	// tabelas de caminho
	lpt := []byte{1, 0, 0, 0, 0, 0, 1, 0, 0, 0}
	binary.LittleEndian.PutUint32(lpt[2:], rootSec)
	mpt := []byte{1, 0, 0, 0, 0, 0, 0, 1, 0, 0}
	binary.BigEndian.PutUint32(mpt[2:], rootSec)
	copy(img[lptSec*sec:], lpt)
	copy(img[mptSec*sec:], mpt)

	// descritor primario
	p := img[pvdSec*sec : pvdSec*sec+sec]
	p[0] = 1
	copy(p[1:], "CD001")
	p[6] = 1
	padStr(p[8:40], "PLAYSTATION")
	padStr(p[40:72], strings.ToUpper(volID))
	both32(p[80:], total)
	both16(p[120:], 1)
	both16(p[124:], 1)
	both16(p[128:], sec)
	both32(p[132:], 10)
	binary.LittleEndian.PutUint32(p[140:], lptSec)
	binary.BigEndian.PutUint32(p[148:], mptSec)
	copy(p[156:], dirRecord([]byte{0}, rootSec, sec, true, t))
	padStr(p[190:318], "")
	padStr(p[318:446], "HTML2PS2")
	padStr(p[446:574], "HTML2PS2")
	padStr(p[574:702], "HTML2PS2 - HTML/CSS/JS PARA PLAYSTATION 2")
	padStr(p[702:739], "")
	padStr(p[739:776], "")
	padStr(p[776:813], "")
	volDate(p[813:], t)
	volDate(p[830:], t)
	copy(p[847:], "0000000000000000")
	volDate(p[864:], t)
	p[881] = 1

	// terminador
	q := img[termSec*sec:]
	q[0] = 255
	copy(q[1:], "CD001")
	q[6] = 1

	for i, f := range files {
		copy(img[int(ext[i])*sec:], f.data)
	}
	return img
}

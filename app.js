// ==========================================
// KONFIGURASI SUPABASE (GANTI DENGAN MILIKMU)
// ==========================================
const SUPABASE_URL = 'https://qlzlfzeaciexgnavomss.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_dI9P-esCy0ZjCDfVTizMNg_1h-Vdt7u';
const ADMIN_PIN = '1234'; // PIN untuk membuka menu Tambah Soal
const WAKTU_PER_SOAL = 60; // Detik per soal

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let bankSoal = [];
let soalAktif = [];
let indexSoal = 0;
let skor = 0;
let jumlahBenar = 0;
let totalWaktuDetik = 0;
let sisaWaktu = WAKTU_PER_SOAL;
let timerInterval = null;
let player = { nama: '', kelas: '' };

function renderMath(el = document.body) {
  if (typeof renderMathInElement === 'function') {
    renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false }
      ],
      throwOnError: false
    });
  }
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadQuestions();
  await loadLeaderboard();
  subscribeLeaderboard();
});

async function loadQuestions() {
  const btnStart = document.getElementById('btnStart');
  const { data, error } = await db.from('questions').select('*').order('id', { ascending: true });

  if (error) {
    console.error(error);
    btnStart.textContent = 'Gagal memuat database (Cek API Key)';
    return;
  }

  bankSoal = data || [];
  if (bankSoal.length === 0) {
    btnStart.textContent = 'Belum ada soal (Tambahkan dulu)';
  } else {
    btnStart.disabled = false;
    btnStart.textContent = `Mulai Kuis (${bankSoal.length} Soal)`;
  }
}

async function loadLeaderboard() {
  const { data, error } = await db
    .from('leaderboard')
    .select('*')
    .order('skor', { ascending: false })
    .order('waktu_detik', { ascending: true })
    .limit(10);

  if (error) return console.error(error);

  const html = data.length
    ? data.map((row, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(row.nama)}</strong></td>
          <td>${escapeHtml(row.kelas)}</td>
          <td><strong>${row.skor}</strong></td>
          <td>${row.waktu_detik}d</td>
        </tr>
      `).join('')
    : '<tr><td colspan="5" class="text-center">Belum ada peserta yang menyelesaikan kuis.</td></tr>';

  document.getElementById('lobbyLeaderboardBody').innerHTML = html;
  document.getElementById('resultLeaderboardBody').innerHTML = html;
}

function subscribeLeaderboard() {
  db.channel('public:leaderboard')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'leaderboard' }, () => {
      loadLeaderboard();
    })
    .subscribe();
}

document.getElementById('formStart').addEventListener('submit', (e) => {
  e.preventDefault();
  player.nama = document.getElementById('inputNama').value.trim();
  player.kelas = document.getElementById('inputKelas').value.trim();

  soalAktif = shuffle(bankSoal);
  indexSoal = 0;
  skor = 0;
  jumlahBenar = 0;
  totalWaktuDetik = 0;

  document.getElementById('viewLobby').classList.add('hidden');
  document.getElementById('viewResult').classList.add('hidden');
  document.getElementById('viewQuiz').classList.remove('hidden');

  tampilkanSoal();
});

function tampilkanSoal() {
  const q = soalAktif[indexSoal];
  sisaWaktu = WAKTU_PER_SOAL;

  document.getElementById('hudProgress').textContent = `${indexSoal + 1}/${soalAktif.length}`;
  document.getElementById('hudScore').textContent = skor;
  document.getElementById('hudTimer').textContent = sisaWaktu;
  document.getElementById('progressBar').style.width = `${(indexSoal / soalAktif.length) * 100}%`;

  const qEl = document.getElementById('questionText');
  qEl.innerHTML = q.pertanyaan;

  document.getElementById('textOptA').innerHTML = q.opsi_a;
  document.getElementById('textOptB').innerHTML = q.opsi_b;
  document.getElementById('textOptC').innerHTML = q.opsi_c;
  document.getElementById('textOptD').innerHTML = q.opsi_d;

  document.querySelectorAll('.option-btn').forEach((btn) => {
    btn.disabled = false;
    btn.classList.remove('correct', 'wrong', 'dimmed');
  });
  document.getElementById('feedbackBox').classList.add('hidden');

  renderMath(document.getElementById('viewQuiz'));

  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    sisaWaktu--;
    document.getElementById('hudTimer').textContent = sisaWaktu;
    if (sisaWaktu <= 0) {
      clearInterval(timerInterval);
      prosesJawaban(null);
    }
  }, 1000);
}

document.querySelectorAll('.option-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    clearInterval(timerInterval);
    prosesJawaban(btn.dataset.opt);
  });
});

function prosesJawaban(pilihanUser) {
  const q = soalAktif[indexSoal];
  const waktuTerpakai = WAKTU_PER_SOAL - sisaWaktu;
  totalWaktuDetik += waktuTerpakai;

  const isBenar = pilihanUser === q.kunci_jawaban;
  let poinDidapat = 0;

  if (isBenar) {
    jumlahBenar++;
    poinDidapat = 1000 + Math.round((sisaWaktu / WAKTU_PER_SOAL) * 500);
    skor += poinDidapat;
    document.getElementById('hudScore').textContent = skor;
  }

  document.querySelectorAll('.option-btn').forEach((btn) => {
    btn.disabled = true;
    const opt = btn.dataset.opt;
    if (opt === q.kunci_jawaban) {
      btn.classList.add('correct');
    } else if (opt === pilihanUser && !isBenar) {
      btn.classList.add('wrong');
    } else {
      btn.classList.add('dimmed');
    }
  });

  const fbTitle = document.getElementById('feedbackTitle');
  if (pilihanUser === null) {
    fbTitle.textContent = `⏰ Waktu Habis! Jawaban benar: ${q.kunci_jawaban}`;
    fbTitle.style.color = '#fbbf24';
  } else if (isBenar) {
    fbTitle.textContent = `✅ Benar! (+${poinDidapat} poin)`;
    fbTitle.style.color = '#10b981';
  } else {
    fbTitle.textContent = `❌ Kurang Tepat! Jawaban benar: ${q.kunci_jawaban}`;
    fbTitle.style.color = '#ef4444';
  }

  const fbExp = document.getElementById('feedbackExplanation');
  fbExp.innerHTML = `<strong>Pembahasan:</strong> ${q.pembahasan}`;
  renderMath(fbExp);

  document.getElementById('btnNext').textContent =
    indexSoal === soalAktif.length - 1 ? 'Lihat Hasil & Leaderboard →' : 'Soal Berikutnya →';
  document.getElementById('feedbackBox').classList.remove('hidden');
}

document.getElementById('btnNext').addEventListener('click', async () => {
  indexSoal++;
  if (indexSoal < soalAktif.length) {
    tampilkanSoal();
  } else {
    await selesaikanKuis();
  }
});

async function selesaikanKuis() {
  document.getElementById('progressBar').style.width = '100%';
  document.getElementById('viewQuiz').classList.add('hidden');
  document.getElementById('viewResult').classList.remove('hidden');

  document.getElementById('resultPlayerInfo').textContent = `${player.nama} — ${player.kelas}`;
  document.getElementById('resScore').textContent = skor;
  document.getElementById('resCorrect').textContent = `${jumlahBenar}/${soalAktif.length}`;
  document.getElementById('resTime').textContent = `${totalWaktuDetik}d`;

  await db.from('leaderboard').insert([{
    nama: player.nama,
    kelas: player.kelas,
    skor: skor,
    benar: jumlahBenar,
    total_soal: soalAktif.length,
    waktu_detik: totalWaktuDetik
  }]);

  await loadLeaderboard();
}

document.getElementById('btnRestart').addEventListener('click', () => {
  document.getElementById('viewResult').classList.add('hidden');
  document.getElementById('viewLobby').classList.remove('hidden');
});

// ==========================================
// MODAL ADMIN & TOOLBAR SIMBOL MATEMATIKA
// ==========================================
const modalAdmin = document.getElementById('modalAdmin');
let activeMathField = document.getElementById('inPertanyaan');

// Lacak kolom input matematika mana yang terakhir diklik pengguna
document.querySelectorAll('.math-input').forEach((field) => {
  field.addEventListener('focus', () => {
    activeMathField = field;
  });
  field.addEventListener('input', updateAdminPreview);
});

// Event tombol simbol cepat
document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!activeMathField) activeMathField = document.getElementById('inPertanyaan');

    const start = activeMathField.selectionStart ?? activeMathField.value.length;
    const end = activeMathField.selectionEnd ?? activeMathField.value.length;
    const currentVal = activeMathField.value;
    const selectedText = currentVal.substring(start, end);

    let insertText = '';
    let newCursorPos = start;

    if (btn.dataset.wrap) {
      const w = btn.dataset.wrap;
      insertText = `${w}${selectedText}${w}`;
      newCursorPos = selectedText ? start + insertText.length : start + w.length;
    } else {
      insertText = btn.dataset.latex || '';
      const offset = parseInt(btn.dataset.offset || insertText.length, 10);
      newCursorPos = start + offset;
    }

    activeMathField.value = currentVal.slice(0, start) + insertText + currentVal.slice(end);
    activeMathField.focus();
    activeMathField.setSelectionRange(newCursorPos, newCursorPos);
    updateAdminPreview();
  });
});

function updateAdminPreview() {
  const preview = document.getElementById('latexPreview');
  const q = document.getElementById('inPertanyaan').value.trim();
  const a = document.getElementById('inA').value.trim();
  const b = document.getElementById('inB').value.trim();
  const c = document.getElementById('inC').value.trim();
  const d = document.getElementById('inD').value.trim();

  if (!q && !a && !b && !c && !d) {
    preview.textContent = '-';
    return;
  }

  let html = `<div>${q || '<em>(Pertanyaan kosong)</em>'}</div>`;
  if (a || b || c || d) {
    html += `<div style="margin-top:0.5rem; font-size:0.9rem; color:#94a3b8;">
      A: ${a || '-'} &nbsp;|&nbsp; B: ${b || '-'} &nbsp;|&nbsp; C: ${c || '-'} &nbsp;|&nbsp; D: ${d || '-'}
    </div>`;
  }
  preview.innerHTML = html;
  renderMath(preview);
}

document.getElementById('btnOpenAdmin').addEventListener('click', () => {
  const pin = prompt('Masukkan PIN Admin untuk menambah soal:');
  if (pin === ADMIN_PIN) {
    modalAdmin.classList.remove('hidden');
    activeMathField = document.getElementById('inPertanyaan');
    activeMathField.focus();
  } else if (pin !== null) {
    alert('PIN salah!');
  }
});

document.getElementById('btnCloseAdmin').addEventListener('click', () => {
  modalAdmin.classList.add('hidden');
});

document.getElementById('formAddQuestion').addEventListener('submit', async (e) => {
  e.preventDefault();
  const newQ = {
    pertanyaan: document.getElementById('inPertanyaan').value.trim(),
    opsi_a: document.getElementById('inA').value.trim(),
    opsi_b: document.getElementById('inB').value.trim(),
    opsi_c: document.getElementById('inC').value.trim(),
    opsi_d: document.getElementById('inD').value.trim(),
    kunci_jawaban: document.getElementById('inKunci').value,
    pembahasan: document.getElementById('inPembahasan').value.trim()
  };

  const { error } = await db.from('questions').insert([newQ]);
  if (error) {
    alert('Gagal menyimpan soal: ' + error.message);
    return;
  }

  alert('Soal integral berhasil ditambahkan!');
  e.target.reset();
  document.getElementById('latexPreview').textContent = '-';
  modalAdmin.classList.add('hidden');
  await loadQuestions();
});

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

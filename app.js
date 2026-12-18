// ==========================================
// KONFIGURASI SUPABASE (WAJIB DIISI!)
// ==========================================
const SUPABASE_URL = 'https://supabase.com';
const SUPABASE_ANON_KEY = 'sb_publishable_aURlUqD3c8UnE40P8ttR_A_G0tOQEyC';

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let currentProfile = null;
let allWargaData = [];
let captchaToken = null;

function onCaptchaSuccess(token) {
  captchaToken = token;
}

// Inisialisasi saat halaman dimuat
window.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    await setupUserSession(session.user);
  } else {
    loadWargaData();
  }
});

// Setup Sesi & Role Admin
async function setupUserSession(user) {
  currentUser = user;
  const { data: profile, error } = await sb
    .from('admin_profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error || !profile) {
    alert('Akun ini belum terdaftar di tabel admin_profiles!');
    await handleLogout();
    return;
  }

  currentProfile = profile;

  document.getElementById('btn-show-login').classList.add('hidden');
  document.getElementById('btn-logout').classList.remove('hidden');
  document.getElementById('admin-tabs').classList.remove('hidden');

  const badge = document.getElementById('user-badge');
  badge.classList.remove('hidden');
  badge.textContent = `${profile.nama_pengurus} (${profile.role === 'super_admin' ? 'Super Admin' : 'Admin RT ' + profile.wilayah_rt})`;

  const banner = document.getElementById('role-banner');
  banner.classList.remove('hidden');
  if (profile.role === 'super_admin') {
    banner.classList.add('bg-indigo-50', 'border-indigo-200', 'text-indigo-900');
    document.getElementById('banner-title').textContent = 'Mode Super Admin';
    document.getElementById('banner-desc').textContent = 'Akses penuh ke seluruh RT dan persetujuan perubahan data.';
  } else {
    banner.classList.add('bg-emerald-50', 'border-emerald-200', 'text-emerald-900');
    document.getElementById('banner-title').textContent = `Mode Admin Wilayah RT ${profile.wilayah_rt}`;
    document.getElementById('banner-desc').textContent = 'Semua pengajuan perubahan data wajib disetujui oleh Super Admin.';
    const filterRt = document.getElementById('filter-rt');
    filterRt.value = profile.wilayah_rt;
    filterRt.disabled = true;
  }

  document.querySelectorAll('.admin-only').forEach(el => el.classList.remove('hidden'));

  await loadWargaData();
  await loadLogData();
}

// Login & Logout
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;

  const options = {};
  if (captchaToken) options.captchaToken = captchaToken;

  const { data, error } = await sb.auth.signInWithPassword({ email, password, options });

  if (error) {
    alert('Gagal Login: ' + error.message);
    return;
  }

  toggleModal('modal-login', false);
  await setupUserSession(data.user);
}

async function handleLogout() {
  await sb.auth.signOut();
  window.location.reload();
}

// Muat Data Warga
async function loadWargaData() {
  const tbody = document.getElementById('tbody-warga');
  tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-slate-500">Memuat data...</td></tr>';

  let query = !currentProfile
    ? sb.from('warga_publik').select('*').order('nama_lengkap', { ascending: true })
    : sb.from('warga').select('*').order('nama_lengkap', { ascending: true });

  const { data, error } = await query;
  if (error) {
    tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-red-500">Error: ${error.message}</td></tr>`;
    return;
  }

  allWargaData = data || [];
  renderTableWarga(allWargaData);
}

function filterData() {
  const keyword = document.getElementById('search-input').value.toLowerCase();
  const rt = document.getElementById('filter-rt').value;

  const filtered = allWargaData.filter(w => {
    const matchNama = w.nama_lengkap.toLowerCase().includes(keyword);
    const matchRt = rt === '' || w.rt === rt;
    return matchNama && matchRt;
  });

  renderTableWarga(filtered);
}

function renderTableWarga(dataList) {
  const tbody = document.getElementById('tbody-warga');
  if (dataList.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-slate-500">Tidak ada data warga ditemukan.</td></tr>';
    return;
  }

  tbody.innerHTML = dataList.map((w, index) => {
    const isAdmin = currentProfile !== null;
    return `
      <tr>
        <td class="p-3 font-medium text-slate-900">${w.nama_lengkap}</td>
        ${isAdmin ? `<td class="p-3 text-xs font-mono">NIK: ${w.nik}<br><span class="text-slate-500">KK: ${w.nkk}</span></td>` : ''}
        <td class="p-3">${w.jenis_kelamin === 'Laki-laki' ? 'L' : 'P'}</td>
        <td class="p-3">${w.dusun || '-'} (RT ${w.rt} / RW ${w.rw})</td>
        <td class="p-3">${w.jenis_pekerjaan || '-'}</td>
        <td class="p-3">${w.status_hubungan_keluarga || '-'}</td>
        ${isAdmin ? `
          <td class="p-3 text-right space-x-1 whitespace-nowrap">
            <button onclick="editByIndex(${index})" class="bg-amber-100 text-amber-800 px-2.5 py-1 rounded text-xs font-medium hover:bg-amber-200">Edit</button>
            <button onclick="hapusByIndex(${index})" class="bg-red-100 text-red-700 px-2.5 py-1 rounded text-xs font-medium hover:bg-red-200">Hapus</button>
          </td>
        ` : ''}
      </tr>
    `;
  }).join('');
}
function editByIndex(index) {
  const keyword = document.getElementById('search-input').value.toLowerCase();
  const rt = document.getElementById('filter-rt').value;
  const filtered = allWargaData.filter(w => w.nama_lengkap.toLowerCase().includes(keyword) && (rt === '' || w.rt === rt));
  openFormWarga('EDIT', filtered[index]);
}

function hapusByIndex(index) {
  const keyword = document.getElementById('search-input').value.toLowerCase();
  const rt = document.getElementById('filter-rt').value;
  const filtered = allWargaData.filter(w => w.nama_lengkap.toLowerCase().includes(keyword) && (rt === '' || w.rt === rt));
  ajukanHapus(filtered[index]);
}

// Form Tambah / Edit
function openFormWarga(aksi, dataWarga = null) {
  document.getElementById('form-warga').reset();
  document.getElementById('f-aksi').value = aksi;
  document.getElementById('f-rt').readOnly = false;

  const fields = [
    'nama_lengkap', 'nik', 'nkk', 'jenis_kelamin', 'tempat_lahir', 'tanggal_lahir',
    'dusun', 'rt', 'rw', 'agama', 'pendidikan_terakhir', 'jenis_pekerjaan',
    'status_perkawinan', 'tanggal_perkawinan', 'status_hubungan_keluarga',
    'kewarganegaraan', 'no_paspor_kitap', 'nama_orang_tua'
  ];

  if (aksi === 'TAMBAH') {
    document.getElementById('form-title').textContent = 'Tambah Data Warga Baru';
    document.getElementById('f-id').value = '';
    if (currentProfile.role === 'admin_rt') {
      document.getElementById('f-rt').value = currentProfile.wilayah_rt;
      document.getElementById('f-rt').readOnly = true;
    }
  } else if (aksi === 'EDIT' && dataWarga) {
    document.getElementById('form-title').textContent = 'Edit Data Warga';
    document.getElementById('f-id').value = dataWarga.id;
    fields.forEach(f => {
      const el = document.getElementById('f-' + f);
      if (el && dataWarga[f]) el.value = dataWarga[f];
    });
    if (currentProfile.role === 'admin_rt') {
      document.getElementById('f-rt').readOnly = true;
    }
  }

  toggleModal('modal-form', true);
}

async function handleFormSubmit(e) {
  e.preventDefault();
  const aksi = document.getElementById('f-aksi').value;
  const wargaId = document.getElementById('f-id').value || null;

  const payloadData = {
    nama_lengkap: document.getElementById('f-nama_lengkap').value,
    nik: document.getElementById('f-nik').value,
    nkk: document.getElementById('f-nkk').value,
    jenis_kelamin: document.getElementById('f-jenis_kelamin').value,
    tempat_lahir: document.getElementById('f-tempat_lahir').value,
    tanggal_lahir: document.getElementById('f-tanggal_lahir').value || null,
    dusun: document.getElementById('f-dusun').value,
    rt: document.getElementById('f-rt').value,
    rw: document.getElementById('f-rw').value,
    agama: document.getElementById('f-agama').value,
    pendidikan_terakhir: document.getElementById('f-pendidikan_terakhir').value,
    jenis_pekerjaan: document.getElementById('f-jenis_pekerjaan').value,
    status_perkawinan: document.getElementById('f-status_perkawinan').value,
    tanggal_perkawinan: document.getElementById('f-tanggal_perkawinan').value || null,
    status_hubungan_keluarga: document.getElementById('f-status_hubungan_keluarga').value,
    kewarganegaraan: document.getElementById('f-kewarganegaraan').value,
    no_paspor_kitap: document.getElementById('f-no_paspor_kitap').value,
    nama_orang_tua: document.getElementById('f-nama_orang_tua').value
  };

  const dataLama = (aksi === 'EDIT' && wargaId)
    ? (allWargaData.find(w => w.id === wargaId) || null)
    : null;

  const { data: logInserted, error: logError } = await sb
    .from('log_perubahan')
    .insert([{
      warga_id: wargaId,
      jenis_aksi: aksi,
      data_lama: dataLama,
      data_baru: payloadData,
      diajukan_oleh: currentUser.id,
      status_approval: 'PENDING'
    }])
    .select()
    .single();

  if (logError) {
    alert('Gagal menyimpan pengajuan: ' + logError.message);
    return;
  }

  if (currentProfile.role === 'super_admin') {
    await prosesApproval(logInserted.id, 'APPROVED');
    alert('Data berhasil disimpan dan tercatat di log!');
  } else {
    alert('Pengajuan berhasil dikirim! Menunggu persetujuan Super Admin.');
  }

  toggleModal('modal-form', false);
  await loadWargaData();
  await loadLogData();
}

async function ajukanHapus(dataWarga) {
  if (!confirm(`Yakin ingin mengajukan penghapusan data warga atas nama ${dataWarga.nama_lengkap}?`)) return;

  const { data: logInserted, error } = await sb
    .from('log_perubahan')
    .insert([{
      warga_id: dataWarga.id,
      jenis_aksi: 'HAPUS',
      data_lama: dataWarga,
      data_baru: dataWarga,
      diajukan_oleh: currentUser.id,
      status_approval: 'PENDING'
    }])
    .select()
    .single();

  if (error) {
    alert('Gagal mengajukan hapus: ' + error.message);
    return;
  }

  if (currentProfile.role === 'super_admin') {
    await prosesApproval(logInserted.id, 'APPROVED');
    alert('Data berhasil dihapus dan tercatat di log.');
  } else {
    alert('Permintaan penghapusan dikirim ke Super Admin.');
  }

  await loadWargaData();
  await loadLogData();
}

// Muat Log & Approval
async function loadLogData() {
  const tbody = document.getElementById('tbody-log');
  const { data, error } = await sb
    .from('log_perubahan')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return;

  const pendingCount = data.filter(d => d.status_approval === 'PENDING').length;
  const badgePending = document.getElementById('badge-pending');
  if (pendingCount > 0) {
    badgePending.textContent = pendingCount;
    badgePending.classList.remove('hidden');
  } else {
    badgePending.classList.add('hidden');
  }

  if (data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-slate-500">Belum ada riwayat perubahan data.</td></tr>';
    return;
  }

  tbody.innerHTML = data.map(log => {
    const tgl = new Date(log.created_at).toLocaleString('id-ID');
    const namaWarga = log.data_baru?.nama_lengkap || log.data_lama?.nama_lengkap || '-';

    let badgeStatus = '';
    if (log.status_approval === 'PENDING') badgeStatus = '<span class="bg-amber-100 text-amber-800 px-2 py-1 rounded text-xs font-semibold">MENUNGGU</span>';
    if (log.status_approval === 'APPROVED') badgeStatus = '<span class="bg-emerald-100 text-emerald-800 px-2 py-1 rounded text-xs font-semibold">DISETUJUI</span>';
    if (log.status_approval === 'REJECTED') badgeStatus = '<span class="bg-red-100 text-red-800 px-2 py-1 rounded text-xs font-semibold">DITOLAK</span>';

    let detailText = `RT ${log.data_baru?.rt || '-'} | NIK: ${log.data_baru?.nik || '-'}`;
    if (log.jenis_aksi === 'EDIT' && log.data_lama) {
      detailText = `<div class="text-xs"><span class="text-red-600 line-through">Lama: ${log.data_lama.nama_lengkap} (${log.data_lama.jenis_pekerjaan || '-'})</span><br><span class="text-emerald-700 font-medium">Baru: ${log.data_baru.nama_lengkap} (${log.data_baru.jenis_pekerjaan || '-'})</span></div>`;
    }

    const isSuperAdminPending = currentProfile.role === 'super_admin' && log.status_approval === 'PENDING';

    return `
      <tr>
        <td class="p-3 text-xs text-slate-500">${tgl}</td>
        <td class="p-3 font-semibold text-xs">${log.jenis_aksi}</td>
        <td class="p-3 font-medium">${namaWarga}</td>
        <td class="p-3">${detailText}</td>
        <td class="p-3">${badgeStatus}</td>
        <td class="p-3 text-right space-x-1 whitespace-nowrap">
          ${isSuperAdminPending ? `
            <button onclick="prosesApproval('${log.id}', 'APPROVED')" class="bg-emerald-600 text-white px-2.5 py-1 rounded text-xs hover:bg-emerald-700">Setujui</button>
            <button onclick="prosesApproval('${log.id}', 'REJECTED')" class="bg-red-600 text-white px-2.5 py-1 rounded text-xs hover:bg-red-700">Tolak</button>
          ` : '<span class="text-xs text-slate-400">-</span>'}
        </td>
      </tr>
    `;
  }).join('');
}

async function prosesApproval(logId, statusBaru) {
  const { error } = await sb
    .from('log_perubahan')
    .update({ status_approval: statusBaru, disetujui_oleh: currentUser.id })
    .eq('id', logId);

  if (error) {
    alert('Gagal memproses persetujuan: ' + error.message);
    return;
  }

  await loadWargaData();
  await loadLogData();
}

// Utilitas UI
function toggleModal(id, show) {
  const el = document.getElementById(id);
  if (show) el.classList.remove('hidden');
  else el.classList.add('hidden');
}

function switchTab(tabId) {
  document.getElementById('tab-warga').classList.add('hidden');
  document.getElementById('tab-approval').classList.add('hidden');
  document.getElementById(tabId).classList.remove('hidden');

  document.getElementById('btn-tab-warga').className = 'pb-2 border-b-2 border-transparent font-medium text-slate-500 hover:text-slate-700 text-sm';
  document.getElementById('btn-tab-approval').className = 'pb-2 border-b-2 border-transparent font-medium text-slate-500 hover:text-slate-700 text-sm';
  document.getElementById('btn-' + tabId).className = 'pb-2 border-b-2 border-blue-600 font-semibold text-blue-600 text-sm';
}

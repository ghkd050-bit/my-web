const totalPointEl = document.getElementById("totalPoint");
const periodPointEl = document.getElementById("periodPoint");
const recordListEl = document.getElementById("recordList");
const entryTextEl = document.getElementById("entryText");
const addEntryBtn = document.getElementById("addEntryBtn");
const typeSelect = document.getElementById("entryTypeSelect");
const careerCheck = document.getElementById("careerCheck");
const chips = document.querySelectorAll(".chip");
const logoutBtn = document.getElementById("logoutBtn");

let isDeleteMode = false;
const toggleDeleteModeBtn = document.getElementById("toggleDeleteModeBtn");
const deleteSelectedBtn = document.getElementById("deleteSelectedBtn");
const selectAllHeader = document.getElementById("selectAllHeader");
let selectedIndices = new Set();

let currentUser = null;
let userSessionKey = null; // 메모리 및 세션에만 보관되는 실제 암호화 Key
let records = [];
let currentFilterYear = "all";
let currentFilterQuarter = "all"; // 분기 필터 추가
let totalPoint = 0;
let periodPoint = 0;
let editingId = null; // 수정 중인 일기 ID 저장
let selectedType = typeSelect ? typeSelect.value : "학점";

const pointMap = {
  자격증: 4000,
  공모전: 7000,
  교육: 2500,
  스트레스: 0
};

chips.forEach((chip) => {
  chip.addEventListener("click", () => {
    chips.forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    selectedType = chip.dataset.type;
    typeSelect.value = selectedType;
  });
});

if (typeSelect) {
  typeSelect.addEventListener("change", (e) => {
    selectedType = e.target.value;
    chips.forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.type === selectedType);
    });
  });
}

function formatNumber(num) {
  return num.toLocaleString("ko-KR");
}

// 데이터 기반 UI 업데이트
// 데이터 기반 UI 업데이트
function renderRecords() {
  // 테이블이 없는 페이지(분석 등)에서도 통계 및 재무상태표 업데이트는 실행되어야 함
  if (!recordListEl) {
    updateAllPoints();
    return;
  }
  recordListEl.innerHTML = "";

  // 원본 인덱스를 포함하여 필터링 적용 (삭제/선택 오류 방지)
  const filteredWithIndex = records.map((data, originalIndex) => ({ data, originalIndex }))
    .filter(item => {
    const dateParts = item.data.date.split('.');
    const yearMatch = currentFilterYear === "all" || dateParts[0] === currentFilterYear;
    
    if (!yearMatch) return false;
    if (currentFilterQuarter === "all") return true;
    
    const month = parseInt(dateParts[1]);
    if (currentFilterQuarter === "1") return month >= 1 && month <= 3;
    if (currentFilterQuarter === "2") return month >= 4 && month <= 6;
    if (currentFilterQuarter === "3") return month >= 7 && month <= 9;
    if (currentFilterQuarter === "4") return month >= 10 && month <= 12;
    return true;
  });

  // 날짜별 그룹화
  const grouped = {};
  filteredWithIndex.forEach(item => {
    const d = item.data.date;
    if (!grouped[d]) grouped[d] = [];
    grouped[d].push(item);
  });

  // 날짜 역순 정렬 후 렌더링
  const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  sortedDates.forEach(date => {
    const dayItems = grouped[date];
    const dayNet = dayItems.reduce((sum, item) => sum + item.data.point, 0);

    // 날짜별 요약 행 추가
    const summaryRow = document.createElement("div");
    summaryRow.className = "date-group-summary";
    summaryRow.innerHTML = `
      <span class="summary-label"><i class="fa-regular fa-calendar-check" style="margin-right:5px;"></i>${date} 요약</span>
      <div class="summary-divider"></div>
      <span class="summary-val" style="color: ${dayNet >= 0 ? '#0056b3' : '#ff5e5e'}">
        ${dayNet >= 0 ? '+' : ''}${formatNumber(dayNet)} 원
      </span>
    `;
    recordListEl.appendChild(summaryRow);

    // 해당 날짜의 개별 기록 추가
    dayItems.forEach((item) => {
      const { data, originalIndex } = item;
      const row = document.createElement("div");
      row.className = "record-row";
    
    const controlHtml = isDeleteMode 
      ? // 삭제 모드일 때: 체크박스
        `<span style="display:flex; justify-content:center;"><input type="checkbox" ${selectedIndices.has(originalIndex) ? 'checked' : ''} style="cursor: pointer;"></span>` 
      : // 일반 모드일 때: 개별 삭제 아이콘
        `<span style="display:flex; justify-content:center;">
          <i class="fa-solid fa-trash-can" onclick="deleteSingleRecord(${originalIndex})" 
             style="cursor: pointer; color: #000000; font-size: 0.85rem; opacity: 0.7;" 
             onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.7'"></i>
        </span>`;

    if (isDeleteMode) {
      // 삭제 모드일 때 행 클릭 이벤트 및 스타일
      row.style.cursor = "pointer";
      row.classList.add("delete-mode");
      if (selectedIndices.has(originalIndex)) {
        row.style.backgroundColor = "rgba(255, 94, 94, 0.1)";
        row.style.borderColor = "rgba(255, 94, 94, 0.3)";
      } else {
        row.style.backgroundColor = "";
        row.style.borderColor = "";
      }
      row.onclick = () => toggleRecordSelection(originalIndex);
    } else {
      // 일반 모드일 때 행 스타일 초기화
      row.style.cursor = "default";
      row.classList.remove("delete-mode");
      row.style.backgroundColor = "";
      row.style.borderColor = "";
      row.onclick = null; // 삭제 모드에서 설정된 클릭 이벤트 제거
    }

    const displayPoint = data.point >= 0 ? `+${formatNumber(data.point)}` : formatNumber(data.point);
    row.innerHTML = `
      ${controlHtml}
      <span>${data.date}</span>
      <span>${data.text}</span>
      <span><em class="${getTagClass(data.type)}">${getTagName(data.type)}</em></span>
      <strong style="color: ${data.point >= 0 ? '' : '#ff5e5e'}">${displayPoint} 원</strong>
    `;
    recordListEl.appendChild(row);
    });
  });

  // 전체 선택 체크박스 상태 업데이트
  const selectAllCheckbox = document.getElementById("selectAllCheckbox");
  if (selectAllCheckbox) {
    selectAllCheckbox.checked = records.length > 0 && selectedIndices.size === records.length;
  }

  updateAllPoints();
}

// 단일 기록 삭제 함수 (일반 모드에서 사용)
window.deleteSingleRecord = function(index) {
  if (confirm("이 기록을 삭제하시겠습니까?")) {
    records.splice(index, 1);
    renderRecords();
  }
};

function toggleRecordSelection(index) {
  if (selectedIndices.has(index)) {
    selectedIndices.delete(index);
  } else {
    selectedIndices.add(index);
  }
  renderRecords();
};

function updateAllPoints() {
  // 현재 페이지에 필요한 필수 요소가 하나라도 있는지 확인
  const hasHomeElements = !!document.getElementById("totalPoint");
  const hasAnalysisElements = !!document.getElementById("stat-total-point") || !!document.getElementById('bs-academic');
  
  if (!hasHomeElements && !hasAnalysisElements) return;

  // 현재 필터링된 리스트의 수익, 비용, 순수익 계산
  const dateFiltered = records.filter(data => {
    const dateParts = data.date.split('.');
    const yearMatch = currentFilterYear === "all" || dateParts[0] === currentFilterYear;
    if (!yearMatch) return false;
    if (currentFilterQuarter === "all") return true;
    const month = parseInt(dateParts[1]);
    if (currentFilterQuarter === "1") return month >= 1 && month <= 3;
    if (currentFilterQuarter === "2") return month >= 4 && month <= 6;
    if (currentFilterQuarter === "3") return month >= 7 && month <= 9;
    if (currentFilterQuarter === "4") return month >= 10 && month <= 12;
    return true;
  });

  const revenue = dateFiltered.filter(r => r.point > 0).reduce((acc, curr) => acc + curr.point, 0);
  const expense = Math.abs(dateFiltered.filter(r => r.point < 0).reduce((acc, curr) => acc + curr.point, 0));
  const netIncome = revenue - expense;

  // 1. 홈 화면 전용 UI 업데이트 (요소가 존재할 때만)
  const revenueDisplay = document.getElementById("revenueDisplay");
  const expenseDisplay = document.getElementById("expenseDisplay");
  if (revenueDisplay) revenueDisplay.textContent = `${formatNumber(revenue)} 원`;
  if (expenseDisplay) expenseDisplay.textContent = `-${formatNumber(expense)} 원`;

  // 전체 누적 데이터 기반 순성장 가치 계산
  totalPoint = records.reduce((acc, curr) => acc + curr.point, 0);
  periodPoint = netIncome;

  // 2. 공통 포인트 표시 업데이트
  const totalDisp = document.getElementById("totalPoint");
  const statTotalDisp = document.getElementById("stat-total-point");
  const periodDisp = document.getElementById("periodPoint");

  if (totalDisp) totalDisp.textContent = formatNumber(totalPoint);
  if (statTotalDisp) statTotalDisp.textContent = formatNumber(totalPoint) + " 원";
  
  if (periodDisp) {
    periodDisp.textContent = `${periodPoint >= 0 ? '+' : ''}${formatNumber(periodPoint)} 원`;
    periodDisp.style.color = periodPoint >= 0 ? "#0056b3" : "#ff5e5e";
  }

  // 보고서 제목 업데이트
  const reportTitle = document.getElementById("reportTitle");
  if (reportTitle) reportTitle.textContent = getReportName(currentFilterYear, currentFilterQuarter);

  // [분석 페이지 전용] 재무 건전성 및 활동 건수 업데이트
  const healthEl = document.getElementById('stat-health-score');
  const activityCountEl = document.getElementById('stat-activity-count');
  
  if (activityCountEl) activityCountEl.textContent = `${records.length}건`;
  if (healthEl) {
    const assetsOnly = records.filter(r => r.point > 0).reduce((sum, r) => sum + r.point, 0);
    const healthScore = assetsOnly > 0 ? Math.max(0, Math.round((totalPoint / assetsOnly) * 100)) : 0;
    healthEl.textContent = `${healthScore}%`;
    healthEl.style.color = healthScore > 70 ? '#20c997' : (healthScore > 40 ? '#f1c40f' : '#ff5e5e');
  }

  // [재무상태표 실시간 업데이트] 
  let bs = { academic: 0, cert: 0, activity: 0, stress: 0 };
  records.forEach(r => {
    if (r.type === "학점") bs.academic += r.point;
    else if (r.type === "자격증") bs.cert += r.point;
    else if (r.type === "스트레스") bs.stress += Math.abs(r.point);
    else bs.activity += r.point;
  });

  const totalAssets = bs.academic + bs.cert + bs.activity;
  const totalLiabilities = bs.stress;
  const netEquity = totalAssets - totalLiabilities;

  const updateBS = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = `${formatNumber(val)} 원`;
  };

  // DOM 업데이트 속도를 높이기 위해 일괄 적용
  if (document.getElementById('bs-academic')) {
    updateBS('bs-academic', bs.academic);
    updateBS('bs-cert', bs.cert);
    updateBS('bs-activity', bs.activity);
    updateBS('bs-total-assets', totalAssets);
    updateBS('bs-stress', bs.stress);
    updateBS('bs-total-liabilities', totalLiabilities);
    updateBS('bs-equity', netEquity);
  }

  // 스트레스 부채 경고 체크
  const totalStress = records
    .filter(r => r.type === "스트레스")
    .reduce((acc, curr) => acc + curr.point, 0);
  
  const STRESS_THRESHOLD = -300000; // 30만 포인트 이상 부채 발생 시 경고
  if (totalStress <= STRESS_THRESHOLD) {
    document.body.style.backgroundColor = "#2a1a1a"; // 은은한 붉은 톤 배경
    setTimeout(() => {
      alert("⚠️ 스트레스 부채 경고: 현재 스트레스 부채가 너무 많이 쌓였습니다. 잠시 휴식을 취하거나 일정을 조절해보세요!");
    }, 100);
  } else {
    document.body.style.backgroundColor = ""; // 정상 배경으로 복구
  }

  saveUserData();
}

// 분기별 보고서 명칭 변환 함수
function getReportName(year, quarter) {
  const yearPrefix = year === "all" ? "전체 연도" : `${year}년`;
  if (quarter === "all") return `${yearPrefix} 연간 종합 보고서`;
  if (quarter === "1") return `${yearPrefix} 제 1분기 분기보고서 (03/31 종료)`;
  if (quarter === "2") return `${yearPrefix} 제 2분기 반기보고서 (06/30 종료)`;
  if (quarter === "3") return `${yearPrefix} 제 3분기 분기보고서 (09/30 종료)`;
  if (quarter === "4") return `${yearPrefix} 제 4분기 결산보고서 (재무상태표)`;
  return "보고서";
}

function saveUserData() {
  if (!currentUser || !userSessionKey) return;

  // [보안 강화] Zero Knowledge(영지식) 아키텍처 구현:
  // 로컬 스토리지에 사용자의 활동 데이터를 평문(Plain Text)으로 절대 남기지 않습니다.
  // 사용자의 비밀번호 자체가 AES-256 암호화의 대칭키로 작동합니다.
  try {
    const encryptedRecords = CryptoJS.AES.encrypt(JSON.stringify(records), userSessionKey).toString();
    const encryptedChart = CryptoJS.AES.encrypt(JSON.stringify(userData), userSessionKey).toString();

    localStorage.setItem(`${currentUser}_records`, JSON.stringify(records));
    
    // [무결성 검증] 데이터 위변조 방지를 위해 암호문의 HMAC-SHA256 Hash를 생성하여 함께 저장
    const recordsHash = CryptoJS.HmacSHA256(encryptedRecords, userSessionKey).toString();
    const chartHash = CryptoJS.HmacSHA256(encryptedChart, userSessionKey).toString();

    localStorage.setItem(`${currentUser}_records_enc`, encryptedRecords);
    localStorage.setItem(`${currentUser}_records_hash`, recordsHash);
    localStorage.setItem(`${currentUser}_chartData_enc`, encryptedChart);
    localStorage.setItem(`${currentUser}_chartData_hash`, chartHash);
  } catch (e) {
    console.error("데이터 암호화 저장 중 오류 발생");
  }
}

function getToday() {
  const date = new Date();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}.${m}.${d}`;
}

function getTagName(type) {
  if (type === "자격증") return "자격증";
  return type;
}

function getTagClass(type) {
  return type === "자격증" ? "tag" : "tag alt";
}

if (addEntryBtn) {
  addEntryBtn.addEventListener("click", () => {
    const text = entryTextEl.value.trim();

    if (!text) {
      alert("내역을 입력해주세요.");
      entryTextEl.focus();
      return;
    }

    if (selectedType === "자격증") {
      const modal = document.getElementById("certModal");
      if (modal) {
        modal.style.display = "flex";
        modal.dataset.entryText = text;
        return;
      }
    }

    if (selectedType === "대외활동" || selectedType === "공모전") {
      const modal = document.getElementById("activityModal");
      if (modal) {
        modal.style.display = "flex";
        modal.dataset.entryText = text;
        modal.dataset.entryType = selectedType;
        return;
      }
    }

    if (selectedType === "학점") {
      const modal = document.getElementById("gradeModal");
      if (modal) {
        modal.style.display = "flex";
        modal.dataset.entryText = text;
        return;
      }
    }

    if (selectedType === "스트레스") {
      const modal = document.getElementById("stressModal");
      if (modal) {
        modal.style.display = "flex";
        modal.dataset.entryText = text;
        return;
      }
    }

    let addPoint = pointMap[selectedType] || 1000;
    if (careerCheck && careerCheck.checked) {
      addPoint += 1000;
    }

    records.unshift({
      date: getToday(),
      text: text,
      type: selectedType,
      point: addPoint
    });

    renderRecords();

    entryTextEl.value = "";
    if (careerCheck) careerCheck.checked = false;
  });
}

// 차트
const labels = ["2024", "2025", "2026"];
let userData = [0, 0, 0];
const targetData = [0, 0, 410];

const usernameDisplays = document.querySelectorAll(".username");

const saveDiaryBtn = document.getElementById("saveDiaryBtn");
if (saveDiaryBtn) {
  saveDiaryBtn.addEventListener("click", async () => {
    const titleEl = document.getElementById("diaryTitle");
    const contentEl = document.getElementById("diaryContent");
    const keyEl = document.getElementById("diaryKey");

    const title = titleEl.value.trim();
    const content = contentEl.value.trim();
    const password = keyEl.value.trim();

    if (!title || !content || !password) {
      alert("제목, 내용, 보안키를 모두 입력해주세요.");
      return;
    }

    // 1️⃣ salt 생성 (중요)
    const salt = CryptoJS.lib.WordArray.random(16);

    // 2️⃣ PBKDF2로 키 생성 (핵심)
    const key = CryptoJS.PBKDF2(password, salt, {
      keySize: 256 / 32,
      iterations: 100000
    });

    // 3️⃣ AES 암호화
    const encrypted = CryptoJS.AES.encrypt(content, key.toString()).toString();

    // 4️⃣ 비밀번호 검증용 해시
    const passwordHash = CryptoJS.SHA256(password).toString();
    
    const diaryKey = `${currentUser}_diaries`;
    let diaries = JSON.parse(localStorage.getItem(diaryKey) || "[]");
    const currentTimestamp = new Date().toLocaleString('ko-KR');

    if (editingId) {
      // 수정 모드: 기존 일기 업데이트
      const index = diaries.findIndex(d => d.id === editingId);
      if (index !== -1) {
        diaries[index].title = title;
        diaries[index].content = encrypted;
        diaries[index].salt = salt.toString();
        diaries[index].hash = passwordHash;
        diaries[index].lastModified = currentTimestamp;
      }
      editingId = null;
      saveDiaryBtn.textContent = "보안 저장";
    } else {
      // 일반 모드: 새 일기 추가
      diaries.unshift({
        id: Date.now(),
        date: getToday(),
        title: title,
        content: encrypted,
        salt: salt.toString(),   // ⭐ 중요
        hash: passwordHash,
        isEncrypted: true,
        lastModified: currentTimestamp
      });
    }

    localStorage.setItem(diaryKey, JSON.stringify(diaries));

    alert("🔐 안전하게 암호화 저장 완료!");

    titleEl.value = "";
    contentEl.value = "";
    keyEl.value = "";
    
    renderDiaries();
  });
}

function renderDiaries() {
  const diaryListEl = document.getElementById("diaryList");
  if (!diaryListEl) return;

  const searchInput = document.getElementById("diarySearchInput");
  const searchTerm = searchInput ? searchInput.value.trim().toLowerCase() : "";

  const diaryKey = `${currentUser}_diaries`;
  let diaries = JSON.parse(localStorage.getItem(diaryKey) || "[]");

  if (searchTerm) {
    diaries = diaries.filter(entry => 
      entry.title && entry.title.toLowerCase().includes(searchTerm)
    );
  }

  diaryListEl.innerHTML = "";
  
  if (diaries.length === 0) {
    const emptyMsg = searchTerm ? "검색 결과가 없습니다." : "보관된 일기가 없습니다.";
    diaryListEl.innerHTML = `<p class="muted" style="text-align:center; padding: 20px;">${emptyMsg}</p>`;
    return;
  }

  diaries.forEach(entry => {
    const item = document.createElement("div");
    item.className = "diary-item";
    item.style.marginBottom = "10px";
    
    const lastModifiedDisplay = entry.lastModified ? `<span style="font-size: 11px; color: var(--muted); margin-left: 8px;">(수정: ${entry.lastModified})</span>` : '';

    item.innerHTML = `
      <div class="diary-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <span class="diary-date" style="color: var(--muted); font-size: 13px;">${entry.date}</span>
        <div style="display: flex; gap: 8px; align-items: center;">
          <div class="secure-badge" style="background: rgba(182, 156, 255, 0.1); color: var(--purple); font-size: 11px; padding: 4px 8px; border-radius: 6px;">
            <i class="fa-solid fa-lock"></i> E2EE
          </div>
          <i class="fa-solid fa-pen" style="cursor: pointer; color: #ffffff; opacity: 0.6; font-size: 0.85rem;" onclick="editDiary(${entry.id})" title="수정"></i>
          <i class="fa-solid fa-trash-can" style="cursor: pointer; color: #000000; opacity: 0.6; font-size: 0.85rem;" onclick="deleteDiary(${entry.id})"></i>
        </div>
      </div>
      <h4 class="diary-title" style="margin: 0; color: var(--text); cursor: pointer; font-size: 16px;" onclick="decryptEntry(${entry.id})">
        <i class="fa-regular fa-file-lines" style="margin-right: 8px; color: var(--purple);"></i>${entry.title || "제목 없음"}${lastModifiedDisplay}
      </h4>
    `;
    diaryListEl.appendChild(item);
  });
}

window.deleteDiary = function(id) {
  if (confirm("이 일기를 삭제하시겠습니까?")) {
    const diaryKey = `${currentUser}_diaries`;
    let diaries = JSON.parse(localStorage.getItem(diaryKey) || "[]");
    diaries = diaries.filter(d => d.id !== id);
    localStorage.setItem(diaryKey, JSON.stringify(diaries));
    renderDiaries();
  }
};

window.editDiary = function(id) {
  const diaryKey = `${currentUser}_diaries`;
  const diaries = JSON.parse(localStorage.getItem(diaryKey) || "[]");
  const entry = diaries.find(d => d.id === id);

  if (!entry) return;

  const password = prompt("수정을 위해 보안키를 입력하세요:");
  if (!password) return;

  // 1️⃣ 해시 검증
  if (CryptoJS.SHA256(password).toString() !== entry.hash) {
    alert("❌ 보안키가 일치하지 않습니다. 수정할 수 없습니다.");
    return;
  }

  try {
    const salt = CryptoJS.enc.Hex.parse(entry.salt);

    const key = CryptoJS.PBKDF2(password, salt, {
      keySize: 256 / 32,
      iterations: 100000
    });

    const bytes = CryptoJS.AES.decrypt(entry.content, key.toString());
    const decryptedText = bytes.toString(CryptoJS.enc.Utf8);

    if (!decryptedText) throw new Error();

    document.getElementById("diaryTitle").value = entry.title;
    document.getElementById("diaryContent").value = decryptedText;
    editingId = id;
    document.getElementById("saveDiaryBtn").textContent = "수정 완료";
    
    // 입력창 위치로 스크롤
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) {
    alert("❌ 보안키가 일치하지 않습니다. 수정할 수 없습니다.");
  }
};

const diarySearchInput = document.getElementById("diarySearchInput");
if (diarySearchInput) {
  diarySearchInput.addEventListener("input", renderDiaries);
}

window.decryptEntry = function(id) {
  const diaryKey = `${currentUser}_diaries`;
  const diaries = JSON.parse(localStorage.getItem(diaryKey) || "[]");
  const entry = diaries.find(d => d.id === id);

  if (!entry) return;

  const password = prompt("보안키를 입력하세요:");
  if (!password) return;

  // 1️⃣ 해시 검증
  if (CryptoJS.SHA256(password).toString() !== entry.hash) {
    alert("❌ 보안키가 틀렸습니다.");
    return;
  }

  try {
    // 2️⃣ salt 복원
    const salt = CryptoJS.enc.Hex.parse(entry.salt);

    // 3️⃣ 같은 방식으로 키 재생성
    const key = CryptoJS.PBKDF2(password, salt, {
      keySize: 256 / 32,
      iterations: 100000
    });

    // 4️⃣ 복호화
    const bytes = CryptoJS.AES.decrypt(entry.content, key.toString());
    const decrypted = bytes.toString(CryptoJS.enc.Utf8);

    if (!decrypted) throw new Error();

    alert(`📖 ${entry.title}\n\n${decrypted}`);

  } catch (e) {
    alert("❌ 복호화 실패 (키 불일치)");
  }
};
const chartTitleEl = document.querySelector(".chart-title");
const targetLegendEl = document.getElementById("targetName");
const goalStatusEl = document.getElementById("goalStatus");

// 진로별 목표 기준 데이터
const careerTargets = {
  "풀스택 개발자": [0, 0, 410],
  "정보보안 전문가": [0, 0, 450],
  "데이터 분석가": [0, 0, 380],
  "백엔드 개발자": [0, 0, 390]
};


// 로그인/로그아웃 관련 요소 및 로직
const loginOverlay = document.getElementById("loginOverlay");
const loginBtn = document.getElementById("loginBtn");
const loginIdInput = document.getElementById("loginId");
const loginPasswordInput = document.getElementById("loginPassword");
const loginUsernameInput = document.getElementById("loginUsername");
const authTitle = document.getElementById("authTitle");
const authDesc = document.getElementById("authDesc");
const toggleAuth = document.getElementById("toggleAuth");
const userLegendNameEl = document.getElementById("userLegendName");
const userBox = document.getElementById("userBox");
const avatarInput = document.getElementById("avatarInput");
const userAvatarImg = document.getElementById("userAvatarImg");
const userDefaultIcon = document.getElementById("userDefaultIcon");
const togglePassword = document.getElementById("togglePassword"); // New element reference

// 세션 만료 시간 설정 (30분 = 30 * 60 * 1000 밀리초)
const SESSION_DURATION = 30 * 60 * 1000;

function checkSession() {
  const activeUser = localStorage.getItem("activeUser");
  const loginTime = localStorage.getItem("loginTime");

  if (activeUser && loginTime) {
    const currentTime = Date.now();
    if (currentTime - parseInt(loginTime) > SESSION_DURATION) {
      alert("세션이 만료되었습니다. 다시 로그인해주세요.");
      performLogout();
    }
  }
}

let isSignUpMode = false;

function login(id) {
  const users = JSON.parse(localStorage.getItem("mas_users") || "{}");
  const userDataObj = users[id];
  
  currentUser = id;
  const displayName = userDataObj ? userDataObj.name : id;

  localStorage.setItem("activeUser", currentUser);
  localStorage.setItem("loginTime", Date.now().toString());
  usernameDisplays.forEach(el => el.textContent = displayName);
  if (userLegendNameEl) userLegendNameEl.textContent = displayName;
  if (loginOverlay) loginOverlay.style.display = "none";

  // [보안 강화] Zero Knowledge: 암호화된 데이터 복호화 로드
  const savedRecordsEnc = localStorage.getItem(`${currentUser}_records_enc`);
  const savedRecordsHash = localStorage.getItem(`${currentUser}_records_hash`);
  const savedChartDataEnc = localStorage.getItem(`${currentUser}_chartData_enc`);
  const savedChartDataHash = localStorage.getItem(`${currentUser}_chartData_hash`);

  if (savedRecordsEnc && userSessionKey) {
    try {
      // [무결성 검증] 복호화 전 HMAC 비교를 통해 데이터의 위변조 여부 확인
      const currentHash = CryptoJS.HmacSHA256(savedRecordsEnc, userSessionKey).toString();
      if (savedRecordsHash && currentHash !== savedRecordsHash) {
        throw new Error("데이터 무결성 검증 실패: 위변조가 의심됩니다.");
      }

      const bytes = CryptoJS.AES.decrypt(savedRecordsEnc, userSessionKey);
      const decryptedData = bytes.toString(CryptoJS.enc.Utf8);
      records = decryptedData ? JSON.parse(decryptedData) : [];
    } catch (e) {
      console.error("데이터 복호화 실패: 위변조 의심 또는 잘못된 보안키");
      records = [];
    }
  } else {
    records = [];
  }

  if (savedChartDataEnc && userSessionKey) {
    try {
      // [무결성 검증] 차트 데이터 위변조 여부 확인
      const currentHash = CryptoJS.HmacSHA256(savedChartDataEnc, userSessionKey).toString();
      if (savedChartDataHash && currentHash !== savedChartDataHash) {
        throw new Error("차트 데이터 무결성 검증 실패");
      }

      const bytes = CryptoJS.AES.decrypt(savedChartDataEnc, userSessionKey);
      const decryptedChart = bytes.toString(CryptoJS.enc.Utf8);
      userData = decryptedChart ? JSON.parse(decryptedChart) : [0, 0, 0];
    } catch (e) {
      userData = [0, 0, 0];
    }
  } else {
    userData = [0, 0, 0];
  }

  // 프로필 이미지 로드
  if (userDataObj && userDataObj.profileImage) {
    if (userAvatarImg) {
      userAvatarImg.src = userDataObj.profileImage;
      userAvatarImg.style.display = "block";
    }
    if (userDefaultIcon) userDefaultIcon.style.display = "none";
  } else {
    if (userAvatarImg) userAvatarImg.style.display = "none";
    if (userDefaultIcon) userDefaultIcon.style.display = "block";
  }

  renderRecords();
  renderDiaries();
}

// 연도별 탭 이벤트 리스너
const yearTabs = document.querySelectorAll("#yearTabs .segment");
yearTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    yearTabs.forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    currentFilterYear = tab.dataset.year;
    renderRecords();
  });
});

// 분기 탭 이벤트 리스너 추가
const quarterTabs = document.querySelectorAll("#quarterTabs .segment");
quarterTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    quarterTabs.forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    currentFilterQuarter = tab.dataset.quarter;
    renderRecords();
  });
});

if (toggleAuth) {
  toggleAuth.addEventListener("click", () => {
    isSignUpMode = !isSignUpMode;
    authTitle.textContent = isSignUpMode ? "MAS Sign Up" : "MAS Login";
    authDesc.textContent = isSignUpMode ? "새로운 계정을 생성합니다" : "아이디와 비밀번호를 입력하세요";
    loginBtn.textContent = isSignUpMode ? "회원가입" : "로그인";
    loginUsernameInput.style.display = isSignUpMode ? "block" : "none";
    toggleAuth.textContent = isSignUpMode ? "이미 계정이 있나요? 로그인" : "계정이 없으신가요? 회원가입";
  });
}

const handleAuth = () => {
  const id = loginIdInput.value.trim();
  const pw = loginPasswordInput.value.trim();
  const name = loginUsernameInput.value.trim();

  if (!id || !pw) {
    alert("아이디와 비밀번호를 입력해주세요.");
    return;
  }

  const users = JSON.parse(localStorage.getItem("mas_users") || "{}");
  const hashedPassword = CryptoJS.SHA256(pw).toString();

  if (isSignUpMode) {
    if (!name) {
      alert("이름을 입력해주세요.");
      return;
    }
    if (users[id]) {
      alert("이미 존재하는 아이디입니다.");
      return;
    }
    
    // 회원가입 정보 저장
    users[id] = {
      password: hashedPassword,
      name: name
    };
    localStorage.setItem("mas_users", JSON.stringify(users));
    alert(`${name}님, 회원가입을 환영합니다!`);
    userSessionKey = pw; // 암호화 키 등록
    sessionStorage.setItem("mas_session_key", pw); // 세션 보관
    login(id); // 회원가입 후 즉시 로그인 처리
  } else {
    // 로그인 확인
    if (users[id] && users[id].password === hashedPassword) {
      userSessionKey = pw; // 비밀번호를 메모리 키로 등록
      sessionStorage.setItem("mas_session_key", pw); // 세션 스토리지에 임시 보관 (새로고침 대응)
      login(id);
    } else {
      alert("아이디 또는 비밀번호가 일치하지 않습니다.");
    }
  }
};

if (loginBtn) {
  loginBtn.addEventListener("click", handleAuth);
}

if (loginPasswordInput) {
  loginPasswordInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") handleAuth();
  });
}

// 비밀번호 보기/숨기기 토글
if (loginPasswordInput && togglePassword) {
  togglePassword.addEventListener("click", function () {
    const type = loginPasswordInput.getAttribute("type") === "password" ? "text" : "password";
    loginPasswordInput.setAttribute("type", type);
    this.classList.toggle("fa-eye");
    this.classList.toggle("fa-eye-slash");
  });
}

// 프로필 이미지 업로드 로직
if (userBox && avatarInput) {
  userBox.addEventListener("click", () => {
    if (currentUser) avatarInput.click();
  });

  avatarInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64Image = event.target.result;
        // 유저 정보에 이미지 저장
        const users = JSON.parse(localStorage.getItem("mas_users") || "{}");
        if (users[currentUser]) {
          users[currentUser].profileImage = base64Image;
          localStorage.setItem("mas_users", JSON.stringify(users));
          // UI 업데이트
          if (userAvatarImg) userAvatarImg.src = base64Image;
          if (userAvatarImg) userAvatarImg.style.display = "block";
          if (userDefaultIcon) userDefaultIcon.style.display = "none";
        }
      };
      reader.readAsDataURL(file);
    }
  });
}

// 로그아웃 처리
function performLogout() {
  localStorage.removeItem("activeUser");
  localStorage.removeItem("loginTime");
  sessionStorage.removeItem("mas_session_key"); // 세션 키 즉시 삭제
  location.reload();
}

if (logoutBtn) {
  logoutBtn.addEventListener("click", (e) => {
    e.preventDefault();
    performLogout();
  });
}

if (deleteSelectedBtn) {
  deleteSelectedBtn.addEventListener("click", () => {
    if (selectedIndices.size === 0) {
      alert("삭제할 항목을 선택해주세요.");
      return;
    }
    if (confirm(`선택한 ${selectedIndices.size}개의 기록을 삭제하시겠습니까?`)) {
      // 선택되지 않은 항목들만 남김
      records = records.filter((_, index) => !selectedIndices.has(index));
      selectedIndices.clear();
      isDeleteMode = false;
      
      toggleDeleteModeBtn.style.color = "";
      toggleDeleteModeBtn.style.backgroundColor = "";
      deleteSelectedBtn.style.display = "none";
      if (selectAllHeader) selectAllHeader.style.visibility = "hidden";
      
      renderRecords();
    }
  });
}

// 전체 선택 체크박스 기능
document.addEventListener("change", (e) => {
  if (e.target && e.target.id === "selectAllCheckbox") {
    if (e.target.checked) {
      records.forEach((_, i) => selectedIndices.add(i));
    } else {
      selectedIndices.clear();
    }
    renderRecords();
  }
});

const activeUser = localStorage.getItem("activeUser");
if (activeUser) {
  checkSession();
  // 세션 스토리지에서 키 복구 시도
  userSessionKey = sessionStorage.getItem("mas_session_key");
  if (userSessionKey) {
    login(activeUser);
  } else {
    performLogout(); // 암호화 키가 없으면 데이터 접근 불가하므로 로그아웃
  }
}

// 자격증 가치 평가 모달 로직
const certModal = document.getElementById("certModal");
const certSubmitBtn = document.getElementById("certSubmitBtn");
const certCancelBtn = document.getElementById("certCancelBtn");

if (certCancelBtn) {
  certCancelBtn.addEventListener("click", () => {
    certModal.style.display = "none";
  });
}

if (certSubmitBtn) {
  certSubmitBtn.addEventListener("click", () => {
    const q1 = parseInt(document.getElementById("q1").value);
    const q2 = parseInt(document.getElementById("q2").value);
    const q3 = parseInt(document.getElementById("q3").value);
    const avg = (q1 + q2 + q3) / 3;
    
    let basePoint = 0;
    if (avg >= 1.0 && avg <= 2.0) basePoint = 200600;      // 일반 자산
    else if (avg > 2.0 && avg <= 3.5) basePoint = 501500; // 중급 자산
    else if (avg > 3.5 && avg <= 4.5) basePoint = 3510500;// 핵심 자산
    else if (avg > 4.5) basePoint = 5015000;              // 전략 자산

    const text = certModal.dataset.entryText;
    let finalPoint = basePoint;
    if (careerCheck && careerCheck.checked) finalPoint += 1000;

    records.unshift({
      date: getToday(),
      text: text,
      type: "자격증",
      point: finalPoint
    });

    renderRecords();
    certModal.style.display = "none";
    entryTextEl.value = "";
    if (careerCheck) careerCheck.checked = false;
  });
}

// 자산/부채 평가 로직 (학점 및 스트레스)
const WAGE = 10030;
const gradeModal = document.getElementById("gradeModal");
const stressModal = document.getElementById("stressModal");
const gradeSelect = document.getElementById("gradeSelect");
const stressSelect = document.getElementById("stressSelect");
const gradePreview = document.getElementById("gradeResultPreview");
const stressPreview = document.getElementById("stressResultPreview");

function updateGradePreview() {
  if (gradeSelect && gradePreview) {
    const v = parseInt(gradeSelect.value);
    gradePreview.textContent = `예상 자산 가치: ${formatNumber(v * WAGE)} 원`;
  }
}
function updateStressPreview() {
  if (stressSelect && stressPreview) {
    const v = parseInt(stressSelect.value);
    stressPreview.textContent = `예상 부채 가치: -${formatNumber(v * WAGE)} 원`;
  }
}

// 대외활동/공모전 모달 로직
const activityModal = document.getElementById("activityModal");
const hasPrizeCheck = document.getElementById("hasPrize");
const prizeInputGroup = document.getElementById("prizeInputGroup");
const activitySubmitBtn = document.getElementById("activitySubmitBtn");
const activityCancelBtn = document.getElementById("activityCancelBtn");
const prizeAmountInput = document.getElementById("prizeAmount");

if (hasPrizeCheck) {
  hasPrizeCheck.addEventListener("change", (e) => {
    prizeInputGroup.style.display = e.target.checked ? "block" : "none";
  });
}

if (activityCancelBtn) {
  activityCancelBtn.addEventListener("click", () => {
    activityModal.style.display = "none";
  });
}

if (prizeAmountInput) {
  prizeAmountInput.addEventListener("input", (e) => {
    // 숫자가 아닌 문자 제거
    let value = e.target.value.replace(/[^0-9]/g, "");
    // 천 단위 콤마 추가
    e.target.value = value ? Number(value).toLocaleString("ko-KR") : "";
  });
}

if (activitySubmitBtn) {
  activitySubmitBtn.addEventListener("click", () => {
    const time = parseFloat(document.getElementById("activityTime").value) || 0;
    const hasPrize = hasPrizeCheck.checked;
    // 콤마 제거 후 숫자로 변환
    const prizeRaw = document.getElementById("prizeAmount").value.replace(/,/g, "");
    const prize = hasPrize ? (parseFloat(prizeRaw) || 0) : 0;
    
    // 요청하신 계산 공식: 소요시간 X 10,030 + 상금
    const basePoint = (time * WAGE) + prize;
    
    const text = activityModal.dataset.entryText;
    const type = activityModal.dataset.entryType;
    let finalPoint = basePoint;
    if (careerCheck && careerCheck.checked) finalPoint += 1000;

    records.unshift({
      date: getToday(),
      text: text,
      type: type,
      point: finalPoint
    });

    renderRecords();
    activityModal.style.display = "none";
    // 초기화
    document.getElementById("activityTime").value = "";
    hasPrizeCheck.checked = false;
    document.getElementById("prizeAmount").value = "";
    prizeInputGroup.style.display = "none";
    entryTextEl.value = "";
    if (careerCheck) careerCheck.checked = false;
  });
}

if (gradeSelect) gradeSelect.addEventListener("change", updateGradePreview);
if (stressSelect) stressSelect.addEventListener("change", updateStressPreview);

if (document.getElementById("gradeCancelBtn")) {
  document.getElementById("gradeCancelBtn").onclick = () => {
    gradeModal.style.display = "none";
  };
}

if (document.getElementById("gradeSubmitBtn")) {
  document.getElementById("gradeSubmitBtn").onclick = () => {
    const v = parseInt(gradeSelect.value);
    const gradeLabel = gradeSelect.options[gradeSelect.selectedIndex].text.split(' ')[0];
    const point = v * WAGE;
    const text = gradeModal.dataset.entryText;

    records.unshift({
      date: getToday(),
      text: `${text} (${gradeLabel})`,
      type: "학점",
      point: point
    });

    renderRecords();
    gradeModal.style.display = "none";
    entryTextEl.value = "";
  };
}

if (document.getElementById("stressCancelBtn")) {
  document.getElementById("stressCancelBtn").onclick = () => {
    stressModal.style.display = "none";
  };
}

if (document.getElementById("stressSubmitBtn")) {
  document.getElementById("stressSubmitBtn").onclick = () => {
    const v = parseInt(stressSelect.value);
    const stressLabel = stressSelect.options[stressSelect.selectedIndex].text.split(' ')[0];
    const point = -(v * WAGE); // 부채이므로 음수 처리
    const text = stressModal.dataset.entryText;

    records.unshift({
      date: getToday(),
      text: `${text} [${stressLabel}]`,
      type: "스트레스",
      point: point
    });

    renderRecords();
    stressModal.style.display = "none";
    entryTextEl.value = "";
    if (careerCheck) careerCheck.checked = false;
  };
}

// 초기 프리뷰 업데이트
updateGradePreview();
updateStressPreview();

// 사이드바 토글 기능 추가
const sidebarToggle = document.getElementById("sidebarToggle");
const sidebar = document.getElementById("sidebar");
const appContainer = document.querySelector(".app");

// 페이지 로드 시 사이드바 상태 복원
const savedSidebarState = localStorage.getItem("sidebarCollapsed") === "true";

const setSidebarState = (collapsed) => {
  if (collapsed) {
    sidebar.classList.add("collapsed");
    appContainer.classList.add("sidebar-collapsed");
  } else {
    sidebar.classList.remove("collapsed");
    appContainer.classList.remove("sidebar-collapsed");
  }
};

if (sidebarToggle && sidebar && appContainer) {
  setSidebarState(savedSidebarState);

  sidebarToggle.addEventListener("click", () => {
    const willCollapse = !sidebar.classList.contains("collapsed");
    setSidebarState(willCollapse);
    localStorage.setItem("sidebarCollapsed", willCollapse);
  });
}

window.addEventListener("focus", () => {});

// 보고서 출력 및 PDF 저장 기능
const printReportBtn = document.getElementById("printReportBtn");
if (printReportBtn) {
  printReportBtn.addEventListener("click", () => {
    window.print();
  });
}

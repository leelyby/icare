
import { useState, useEffect } from "react";
import { auth, db, googleProvider, hasFirebase } from "./firebase";
import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch
} from "firebase/firestore";

const AVATAR_LIBRARY = {
  boy: ["/avatars/boy-1.png", "/avatars/boy-2.png"],
  girl: ["/avatars/girl-1.png", "/avatars/girl-2.png"],
  boySick: "/avatars/boy-sick.png",
  girlSick: "/avatars/girl-sick.png"
};

function getDefaultAvatar(gender = "girl") {
  return (AVATAR_LIBRARY[gender] || AVATAR_LIBRARY.girl)[0];
}

function getAvatarChoices(gender = "girl") {
  return AVATAR_LIBRARY[gender] || AVATAR_LIBRARY.girl;
}

function hasRecentSickRecord(child) {
  const latestDate = (child?.sickRecords || [])
    .map((record) => record?.date)
    .filter(Boolean)
    .sort((a, b) => new Date(b) - new Date(a))[0];
  if (!latestDate) return false;
  const diff = Date.now() - new Date(latestDate).getTime();
  return diff >= 0 && diff <= 1000 * 60 * 60 * 24 * 7;
}

function getDisplayedAvatar(child, fallback = BABY_LOGO) {
  if (!child) return fallback;
  if (hasRecentSickRecord(child)) {
    return child.gender === "boy" ? AVATAR_LIBRARY.boySick : AVATAR_LIBRARY.girlSick;
  }
  return child.avatar || getDefaultAvatar(child.gender);
}

const BABY_LOGO = "/avatars/girl_boy.jpg";

const VACCINE_SCHEDULE = [
  {
    period: "출생 직후",
    icon: "🍼",
    accent: "#FF9800",
    weeksRef: 0,
    vaccines: [
      { id: "hepb1", name: "B형간염", round: "1차", desc: "B형간염 1차 접종", weeks: 0 },
      { id: "bcg", name: "BCG", round: "1회", desc: "결핵 예방 접종", weeks: 0 }
    ]
  },
  {
    period: "생후 1개월",
    icon: "🌱",
    accent: "#FFC107",
    weeksRef: 4,
    vaccines: [
      { id: "hepb2", name: "B형간염", round: "2차", desc: "B형간염 2차 접종", weeks: 4 }
    ]
  },
  {
    period: "생후 2개월",
    icon: "💉",
    accent: "#E91E63",
    weeksRef: 8,
    vaccines: [
      { id: "dtap1", name: "DTaP", round: "1차", desc: "디프테리아·파상풍·백일해 1차", weeks: 8 },
      { id: "ipv1", name: "소아마비(IPV)", round: "1차", desc: "소아마비 1차 접종", weeks: 8 },
      { id: "hib1", name: "히브(Hib)", round: "1차", desc: "히브 1차 접종", weeks: 8 },
      { id: "pcv1", name: "폐렴구균", round: "1차", desc: "폐렴구균 1차 접종", weeks: 8 },
      { id: "rv1", name: "로타바이러스", round: "1차", desc: "로타바이러스 1차 접종", weeks: 8 }
    ]
  },
  {
    period: "생후 4개월",
    icon: "🩺",
    accent: "#FFB74D",
    weeksRef: 16,
    vaccines: [
      { id: "dtap2", name: "DTaP", round: "2차", desc: "디프테리아·파상풍·백일해 2차", weeks: 16 },
      { id: "ipv2", name: "소아마비(IPV)", round: "2차", desc: "소아마비 2차 접종", weeks: 16 },
      { id: "hib2", name: "히브(Hib)", round: "2차", desc: "히브 2차 접종", weeks: 16 },
      { id: "pcv2", name: "폐렴구균", round: "2차", desc: "폐렴구균 2차 접종", weeks: 16 },
      { id: "rv2", name: "로타바이러스", round: "2차", desc: "로타바이러스 2차 접종", weeks: 16 }
    ]
  },
  {
    period: "생후 6개월",
    icon: "🧸",
    accent: "#BA68C8",
    weeksRef: 24,
    vaccines: [
      { id: "hepb3", name: "B형간염", round: "3차", desc: "B형간염 3차 접종", weeks: 24 },
      { id: "dtap3", name: "DTaP", round: "3차", desc: "디프테리아·파상풍·백일해 3차", weeks: 24 },
      { id: "ipv3", name: "소아마비(IPV)", round: "3차", desc: "소아마비 3차 접종", weeks: 24 },
      { id: "hib3", name: "히브(Hib)", round: "3차", desc: "히브 3차 접종", weeks: 24 },
      { id: "pcv3", name: "폐렴구균", round: "3차", desc: "폐렴구균 3차 접종", weeks: 24 }
    ]
  },
  {
    period: "생후 12~15개월",
    icon: "🎈",
    accent: "#4DB6AC",
    weeksRef: 56,
    vaccines: [
      { id: "mmr1", name: "MMR", round: "1차", desc: "홍역·유행성이하선염·풍진 1차", weeks: 56 },
      { id: "var1", name: "수두", round: "1회", desc: "수두 예방 접종", weeks: 56 },
      { id: "hib4", name: "히브(Hib)", round: "추가", desc: "히브 추가 접종", weeks: 56 },
      { id: "pcv4", name: "폐렴구균", round: "추가", desc: "폐렴구균 추가 접종", weeks: 56 }
    ]
  },
  {
    period: "생후 15~18개월",
    icon: "🧡",
    accent: "#EF9A9A",
    weeksRef: 68,
    vaccines: [
      { id: "dtap4", name: "DTaP", round: "4차", desc: "디프테리아·파상풍·백일해 4차", weeks: 68 }
    ]
  },
  {
    period: "만 4~6세",
    icon: "🎒",
    accent: "#64B5F6",
    weeksRef: 208,
    vaccines: [
      { id: "dtap5", name: "DTaP", round: "5차", desc: "디프테리아·파상풍·백일해 5차", weeks: 208 },
      { id: "ipv4", name: "소아마비(IPV)", round: "4차", desc: "소아마비 4차 접종", weeks: 208 },
      { id: "mmr2", name: "MMR", round: "2차", desc: "홍역·유행성이하선염·풍진 2차", weeks: 208 }
    ]
  }
];
const BEIGE = {
  appBg: "#F5F9FF",
  card: "#FFFFFF",
  cardSoft: "#EEF6FF",
  line: "#D7E4F0",
  text: "#26435A",
  subtext: "#6E8497",
  primary: "#DDEBFA",
  primaryDark: "#3E6F93",
  accent: "#7EA9C4",
  success: "#79A98B",
  warning: "#E1B86A",
};
const GIRL_EMOJI = ["🎀", "🌸", "🍓", "🧁", "🐰", "🦄"];
const BOY_EMOJI = ["🧢", "⚽", "🚗", "🧸", "🐻", "🦊"];
const CHILD_COLORS = ["#E6B8A2", "#7EA9C4", "#B5D4C5", "#E3CB95", "#AAB9EA", "#DDAFC1"];
const ALL_VACCINES = VACCINE_SCHEDULE.flatMap((section) => section.vaccines);
const SCREENINGS = [
  { id: "screening_1", name: "1차 검진", range: "생후 14~35일", startDays: 14, endDays: 35, icon: "🩺", items: ["성장 확인", "수유 상담"] },
  { id: "screening_2", name: "2차 검진", range: "생후 4~6개월", startDays: 120, endDays: 210, icon: "📋", items: ["발달 확인", "영양 상담"] },
  { id: "screening_3", name: "3차 검진", range: "생후 9~12개월", startDays: 270, endDays: 390, icon: "🧠", items: ["이유식 점검", "발달 검사"] },
  { id: "screening_4", name: "4차 검진", range: "생후 18~24개월", startDays: 540, endDays: 720, icon: "👣", items: ["언어 발달", "생활 습관"] },
  { id: "screening_5", name: "5차 검진", range: "생후 30~36개월", startDays: 900, endDays: 1080, icon: "🌱", items: ["성장 평가", "발달 상담"] }
];

const ageInDays = (bd) => Math.max(0, Math.floor((Date.now() - new Date(bd)) / 86400000));
const ageInWeeks = (bd) => Math.floor(ageInDays(bd) / 7);
const ageInMonths = (bd) => Math.floor(ageInDays(bd) / 30.5);
const ageText = (bd) => {
  const days = ageInDays(bd);
  const months = ageInMonths(bd);
  if (months < 1) return `${days}일`;
  if (months < 12) return `${months}개월차`;
  const years = Math.floor(months / 12);
  const restMonths = months % 12;
  return restMonths ? `만 ${years}세 ${restMonths}개월` : `만 ${years}세`;
};
const ageTextPrecise = (bd) => {
  const days = ageInDays(bd);
  const months = ageInMonths(bd);
  if (months < 1) return `${days}일 [D+${days}일]`;
  if (months < 12) return `${months}개월차 [D+${days}일]`;
  const years = Math.floor(months / 12);
  const restMonths = months % 12;
  return restMonths ? `만 ${years}세 ${restMonths}개월 [D+${days}일]` : `만 ${years}세 [D+${days}일]`;
};
const addWeeks = (bd, w) => { const d = new Date(bd); d.setDate(d.getDate() + w * 7); return d; };
const fmt = (d) => {
  const dt = new Date(d);
  return `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, "0")}.${String(dt.getDate()).padStart(2, "0")}`;
};
const daysUntil = (dt) => Math.round((new Date(dt) - Date.now()) / 86400000);
const WEIGHT_AVERAGES = [
  { maxMonths: 1, avg: 4.2 },
  { maxMonths: 3, avg: 6.1 },
  { maxMonths: 6, avg: 7.8 },
  { maxMonths: 9, avg: 8.6 },
  { maxMonths: 12, avg: 9.4 },
  { maxMonths: 18, avg: 10.7 },
  { maxMonths: 24, avg: 11.9 },
  { maxMonths: 36, avg: 14.2 },
  { maxMonths: 48, avg: 16.4 },
  { maxMonths: 60, avg: 18.3 },
  { maxMonths: 72, avg: 20.6 }
];
const getWeightAverage = (months) => (WEIGHT_AVERAGES.find(item => months <= item.maxMonths) || WEIGHT_AVERAGES[WEIGHT_AVERAGES.length - 1]).avg;
const HEIGHT_AVERAGES = [
  { maxMonths: 1, avg: 53.0 },
  { maxMonths: 3, avg: 61.0 },
  { maxMonths: 6, avg: 67.0 },
  { maxMonths: 9, avg: 71.5 },
  { maxMonths: 12, avg: 75.0 },
  { maxMonths: 18, avg: 81.0 },
  { maxMonths: 24, avg: 86.5 },
  { maxMonths: 36, avg: 96.0 },
  { maxMonths: 48, avg: 103.0 },
  { maxMonths: 60, avg: 110.0 },
  { maxMonths: 72, avg: 116.0 }
];
const getHeightAverage = (months) => (HEIGHT_AVERAGES.find(item => months <= item.maxMonths) || HEIGHT_AVERAGES[HEIGHT_AVERAGES.length - 1]).avg;
const getPercentDiff = (value, average) => {
  if (!value || !average) return null;
  return Math.round(((value - average) / average) * 100);
};
const getGrowthStatusLabel = (percent) => {
  if (percent === null || percent === undefined) return "분석 전";
  if (percent >= 8) return "조금 빠름";
  if (percent <= -8) return "느림";
  return "정상";
};
const getGrowthTrendText = (diff, unit) => {
  if (diff > 0.6 && unit === "kg") return "?됯퇏蹂대떎 泥댁쨷 利앷?媛 鍮좊Ⅸ ?몄씠?먯슂.";
  if (diff < -0.6 && unit === "kg") return "?됯퇏蹂대떎 泥댁쨷 利앷?媛 ?먮┛ ?몄씠?먯슂.";
  if (diff > 0) return "최근 기록보다 조금 더 성장했어요.";
  if (diff < 0) return "최근 기록보다 낮게 측정되었어요. 다시 확인해 보세요.";
  return "최근 기록과 비슷한 성장 흐름이에요.";
};
const SICK_QUICK_OPTIONS = ["열", "기침", "콧물", "설사", "구토", "분수토", "자주 게워냄", "복통"];
const formatFamilyRole = (role) => role === "viewer" ? "보기 전용" : role === "editor" ? "공동 편집" : "가족 관리자";
const getLatestSickRecord = (targetChild) => {
  const list = [...(targetChild?.sickRecords || [])];
  return list.sort((a, b) => new Date(b.date) - new Date(a.date))[0] || null;
};
const getSickStatusText = (record) => {
  if (!record) return "증상 기록이 아직 없어요.";
  const parts = [];
  if (record.symptoms) parts.push(record.symptoms);
  if (record.temperature) parts.push(`${record.temperature}℃`);
  if (record.medicine) parts.push(`약 ${record.medicine}`);
  return parts.join(" · ") || "기록된 증상이 없어요.";
};
const HEALTH_SYMPTOM_OPTIONS = [...SICK_QUICK_OPTIONS];
const MEDICINE_CHECK_TABS = [
  { key: false, label: "복용 전" },
  { key: true, label: "복용 완료" }
];
const getHealthStatusText = (record) => {
  if (!record) return "증상 기록이 아직 없어요.";
  const parts = [];
  if (record.symptoms) parts.push(record.symptoms);
  if (record.temperature) parts.push(`${record.temperature}℃`);
  if (record.medicine) parts.push(`약 ${record.medicine}`);
  if (record.medicineTaken) parts.push("복용 완료");
  return parts.join(" · ") || "기록된 상태가 없어요.";
};
const getTodayKey = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
const parseTimeToMinutes = (time) => {
  if (!time || !time.includes(":")) return null;
  const [hours, minutes] = time.split(":").map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return hours * 60 + minutes;
};
const formatClockLabel = (time) => {
  const total = parseTimeToMinutes(time);
  if (total === null) return time;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const meridiem = hours < 12 ? "오전" : "오후";
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${meridiem} ${displayHour}:${String(minutes).padStart(2, "0")}`;
};
const normalizeMedicationTimes = (text) => {
  return Array.from(
    new Set(
      String(text || "")
        .split(",")
        .map((item) => item.trim())
        .filter((item) => /^([01]\d|2[0-3]):([0-5]\d)$/.test(item))
    )
  ).sort((a, b) => parseTimeToMinutes(a) - parseTimeToMinutes(b));
};
const getMedicationChecksForDate = (medication, dateKey = getTodayKey()) => medication?.checks?.[dateKey] || [];
const isMedicationCheckedForDate = (medication, time, dateKey = getTodayKey()) => getMedicationChecksForDate(medication, dateKey).includes(time);
const getDueMedicationItems = (targetChild, now = new Date()) => {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const dateKey = getTodayKey();
  return (targetChild?.medications || [])
    .flatMap((medication) =>
      (medication.times || []).map((time) => {
        const minutes = parseTimeToMinutes(time);
        return {
          id: `${medication.id}-${time}`,
          medId: medication.id,
          name: medication.name,
          dose: medication.dose,
          time,
          label: `${medication.name} · ${formatClockLabel(time)}`,
          overdue: minutes !== null ? minutes <= currentMinutes : false,
          checked: isMedicationCheckedForDate(medication, time, dateKey),
        };
      })
    )
    .filter((item) => !item.checked)
    .sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));
};
const MONTHLY_GUIDE_FEED = [
  { id: "newborn-rhythm", minDays: 0, maxDays: 29, icon: "🍼", title: "수유와 수면 리듬", body: "신생아 시기에는 수유 간격과 수면 패턴을 짧게라도 기록해 두면 도움이 돼요." },
  { id: "one-month-burp", minDays: 30, maxDays: 59, icon: "🌿", title: "트림과 게워냄 체크", body: "먹고 난 뒤 트림을 충분히 시키고 자주 게우는지 살펴보세요." },
  { id: "two-month-eye", minDays: 60, maxDays: 89, icon: "👀", title: "눈맞춤과 반응 보기", body: "눈맞춤과 소리에 대한 반응이 늘어나는 시기라 표정과 반응을 자주 확인해 보세요." },
  { id: "three-month-tummy", minDays: 90, maxDays: 119, icon: "↩️", title: "뒤집기 준비", body: "엎드려 놀기 시간을 짧게 늘리면서 목과 어깨 힘을 길러 주세요." },
  { id: "four-month-drool", minDays: 120, maxDays: 149, icon: "🧴", title: "침독 주의보", body: "침이 많아질 수 있어 턱과 목 주변을 자주 닦고 보습도 챙겨 주세요." },
  { id: "five-month-sleep", minDays: 150, maxDays: 179, icon: "🌙", title: "수면 리듬 잡기", body: "낮잠 시간과 밤잠 루틴을 조금씩 일정하게 맞추면 밤잠이 더 편해질 수 있어요." },
  { id: "six-month-weaning", minDays: 180, maxDays: 209, icon: "🥣", title: "이유식 시작", body: "지금 시기에는 이유식을 천천히 시작하고 알레르기 반응도 함께 살펴보세요." },
  { id: "seven-month-seat", minDays: 210, maxDays: 239, icon: "🪑", title: "앉기 연습", body: "혼자 앉으려는 시도가 늘 수 있어 주변에 부딪힐 물건을 정리해 주세요." },
  { id: "eight-month-teeth", minDays: 240, maxDays: 269, icon: "🦷", title: "치아 체크", body: "잇몸을 닦아 주고 치아가 보이면 불소 관리와 칫솔 적응을 준비해 주세요." },
  { id: "nine-month-separation", minDays: 270, maxDays: 299, icon: "🤍", title: "낯가림 시기", body: "낯가림이 심해질 수 있어 익숙한 사람과 환경에서 천천히 적응을 도와주세요." },
  { id: "ten-month-standing", minDays: 300, maxDays: 329, icon: "👣", title: "잡고 서기", body: "잡고 서거나 이동을 시도할 수 있어 미끄럼 방지와 모서리 보호를 점검해 주세요." },
  { id: "eleven-month-finger", minDays: 330, maxDays: 359, icon: "🖐️", title: "소근육 놀이", body: "손가락으로 집는 행동이 늘어나는 시기라 작은 물건 삼킴 사고를 조심해 주세요." },
  { id: "twelve-month-walk", minDays: 360, maxDays: 389, icon: "🚶", title: "첫걸음 준비", body: "걷기 시작 전후에는 발에 잘 맞는 양말과 안전한 실내 동선을 만들어 주세요." },
  { id: "thirteen-month-language", minDays: 390, maxDays: 419, icon: "💬", title: "첫 말 자극", body: "짧은 단어를 반복해서 들려주고 아이의 소리에 반응해 주면 언어 발달에 도움이 돼요." },
  { id: "fourteen-month-appetite", minDays: 420, maxDays: 449, icon: "🍚", title: "식사 거부 살피기", body: "먹는 양이 들쭉날쭉할 수 있어 한 번 양보다 하루 전체 섭취를 봐 주세요." },
  { id: "fifteen-month-molar", minDays: 450, maxDays: 479, icon: "🦷", title: "어금니 전 관리", body: "치아 사이를 닦는 습관과 간식 후 물 마시기를 같이 연습해 주세요." },
  { id: "sixteen-month-climb", minDays: 480, maxDays: 509, icon: "🛋️", title: "오르내리기 주의", body: "소파나 침대에 오르려는 시도가 늘 수 있어 추락 사고를 특히 조심해 주세요." },
  { id: "seventeen-month-routine", minDays: 510, maxDays: 539, icon: "🧸", title: "생활 루틴 유지", body: "수면과 식사 루틴이 흔들리기 쉬워도 큰 틀은 일정하게 지켜 주는 것이 좋아요." },
  { id: "eighteen-month-tantrum", minDays: 540, maxDays: 569, icon: "🌈", title: "감정 표현 늘기", body: "고집과 떼가 늘 수 있어 짧고 분명한 말로 반응해 주면 안정에 도움이 돼요." },
  { id: "nineteen-month-outdoor", minDays: 570, maxDays: 599, icon: "☀️", title: "바깥놀이 늘리기", body: "에너지가 많아지는 시기라 짧게라도 바깥놀이 시간을 확보해 주세요." },
  { id: "twenty-month-language", minDays: 600, maxDays: 629, icon: "📚", title: "그림책 반복 읽기", body: "같은 그림책을 반복해서 읽어 주면 말과 이해력이 자라나는 데 도움이 돼요." },
  { id: "twentyone-month-teeth", minDays: 630, maxDays: 659, icon: "🪥", title: "양치 습관 다지기", body: "하루 두 번 양치 루틴을 익히고 거부가 심하면 짧고 자주 연습해 보세요." },
  { id: "twentytwo-month-sleep", minDays: 660, maxDays: 689, icon: "😴", title: "낮잠 시간 조절", body: "밤잠이 늦어지면 낮잠 시간이 너무 길지 않은지 함께 확인해 주세요." },
  { id: "twentythree-month-safety", minDays: 690, maxDays: 719, icon: "🛡️", title: "활동량 증가 주의", body: "달리기와 점프 시도가 늘어나는 시기라 문, 서랍, 모서리 안전을 다시 점검해 주세요." },
  { id: "twentyfour-month-routine", minDays: 720, maxDays: 759, icon: "⭐", title: "두 돌 전 생활 점검", body: "두 돌 전후에는 식사, 수면, 배변, 놀이 루틴을 한 번 정리해 두면 좋아요." },
];
const getMonthlyGuideFeed = (targetChild) => {
  if (!targetChild) return [];
  const days = ageInDays(targetChild.birthdate);
  const months = ageInMonths(targetChild.birthdate);
  if (months >= 24) return [];
  const matched = MONTHLY_GUIDE_FEED.filter((item) => days >= item.minDays && days <= item.maxDays);
  return matched.slice(0, 3);
};
const EMERGENCY_MANUALS = [
  {
    id: "fever-emergency",
    title: "갑자기 열이 날 때",
    summary: "체온 확인, 옷 가볍게, 수분 보충 순서로 먼저 대응해요.",
    body: "38도 이상 열이 나면 먼저 체온을 다시 확인하고, 두꺼운 옷은 벗기고 미지근한 환경을 만들어 주세요. 수분을 조금씩 자주 먹이고, 고열이 계속되거나 아이가 축 처지면 바로 진료를 받아야 해요.",
  },
  {
    id: "swallow",
    title: "이물질을 삼켰을 때",
    summary: "억지로 토하게 하지 말고, 숨쉬기 상태를 먼저 살펴요.",
    body: "입안에 남아 있는 이물질이 보이면 안전하게 제거하고, 억지로 토하게 하지는 마세요. 기침이 심하거나 숨쉬기 어려워 보이면 즉시 119 또는 응급실로 이동해야 해요.",
  },
  {
    id: "fall",
    title: "낙상 후 확인할 점",
    summary: "울음, 구토, 처짐, 보행 이상 여부를 관찰해요.",
    body: "머리를 부딪혔다면 바로 안정을 취하게 하고 반복 구토, 심한 졸림, 계속 보챔, 평소와 다른 움직임이 있는지 관찰해 주세요. 이상이 있으면 바로 진료를 받아야 해요.",
  },
];
const PEDIATRIC_GUIDE = [
  {
    name: "해맑은 소아과",
    rating: 4.8,
    reviews: 128,
    info: "예방접종과 영유아 진료 후기가 많은 동네 소아과",
    summary: "초보 부모도 보기 쉽게 설명해 준다는 후기가 많아요."
  },
  {
    name: "우리동네 어린이병원",
    rating: 4.6,
    reviews: 94,
    info: "주말 진료와 감기 진료 후기가 많은 병원",
    summary: "기침, 콧물 증상 진료 경험이 많아 참고하기 좋아요."
  },
  {
    name: "맘편한 야간의원",
    rating: 4.7,
    reviews: 76,
    info: "야간 진료와 응급 안내가 잘 되어 있는 병원",
    summary: "밤에 아이가 아플 때 찾기 좋다는 의견이 많아요."
  }
];
const getSeasonalVirusRecommendation = () => {
  const month = new Date().getMonth() + 1;
  if ([11, 12, 1, 2, 3].includes(month)) {
    return { badge: "겨울철 추천", text: "RSV · 독감 정보를 먼저 확인해 보세요." };
  }
  if ([4, 5, 6].includes(month)) {
    return { badge: "환절기 추천", text: "장염 · RSV 정보를 먼저 확인해 보세요." };
  }
  if ([7, 8, 9].includes(month)) {
    return { badge: "여름철 추천", text: "장염 정보를 먼저 확인해 보세요." };
  }
  return { badge: "계절 추천", text: "장염 · RSV · 독감 정보를 함께 확인해 보세요." };
};
const PARENTING_CONTENT = [
  {
    id: "fever",
    title: "열날 때 대처법",
    summary: "체온과 아이 컨디션을 먼저 확인해 주세요.",
    body: "아이가 열이 나면 먼저 체온을 정확히 재고, 얇게 입히고 수분을 자주 먹이는 것이 좋아요. 해열제를 먹였는데도 고열이 계속되거나 처져 보이면 바로 진료를 받아 주세요."
  },
  {
    id: "diarrhea",
    title: "설사 시 대응",
    summary: "탈수를 막는 것이 가장 중요해요.",
    body: "설사를 하면 물, 분유, 모유를 너무 오래 끊지 말고 조금씩 자주 먹이는 것이 좋아요. 소변 양이 줄거나 입술이 마르고 처지면 탈수 신호일 수 있어 진료가 필요해요."
  },
  {
    id: "vaccine",
    title: "예방접종 가이드",
    summary: "접종 전 컨디션과 접종 후 반응을 함께 체크해 주세요.",
    body: "예방접종 전에는 아이가 아프지 않은지, 컨디션이 괜찮은지 확인하고 접종 수첩이나 앱 기록도 함께 보는 것이 좋아요. 접종 후에는 주사 부위 붓기, 발열, 보챔 여부를 관찰해 주세요."
  },
  {
    id: "season",
    title: "계절별 유행 질환 예방법",
    summary: "손 씻기와 실내 환기, 외출 후 위생 관리가 기본이에요.",
    body: "환절기와 겨울철에는 호흡기 질환이 늘기 쉬워요. 외출 후 손 씻기, 실내 환기, 장난감 소독, 가족 건강 상태 확인을 생활화해 주세요."
  },
  {
    id: "vomit",
    title: "분수토와 자주 게워냄",
    summary: "반복되거나 양이 많으면 진료로 확인해 주세요.",
    body: "먹고 난 뒤 조금 게우는 것은 흔할 수 있지만, 분수토처럼 세게 하거나 반복 횟수가 많고 체중이 늘지 않으면 진료를 받아 보는 것이 좋아요. 수유량과 수유 간격도 함께 기록해 주세요."
  },
  {
    id: "atopy",
    title: "아토피 피부염 관리",
    summary: "보습, 자극 줄이기, 긁지 않게 관리하는 것이 중요해요.",
    body: "아토피가 의심되면 목욕 후 3분 안에 보습제를 충분히 바르고, 땀이나 건조함으로 가려움이 심해지지 않게 실내 온도와 습도를 적절히 유지해 주세요. 옷은 부드러운 면 소재로 입히고, 피부가 진물 나거나 잠을 못 잘 정도로 가려우면 소아청소년과나 피부과 진료를 받아 보시는 것이 좋아요."
  },
  {
    id: "eye-discharge",
    title: "눈곱과 고름이 낄 때",
    summary: "누런 눈곱, 눈꺼풀 붓기, 충혈이 함께 보이면 진료가 필요할 수 있어요.",
    body: "잠에서 깼을 때 눈곱이 조금 끼는 것은 흔할 수 있지만, 누렇거나 끈적한 고름처럼 많이 나오고 눈이 빨갛게 충혈되거나 눈꺼풀이 붓는다면 결막염이나 눈물길 문제일 수 있어요. 깨끗한 거즈나 물수건으로 안쪽에서 바깥쪽으로 부드럽게 닦아 주고, 반복되거나 심해지면 소아청소년과나 안과 진료를 받아 보시는 것이 좋아요."
  },
  {
    id: "virus-gastro",
    title: "장염(노로·로타) 정보",
    summary: "구토, 설사, 탈수 신호를 먼저 확인하고 수분 보충을 서둘러 주세요.",
    body: "장염이 의심되면 구토와 설사 횟수, 소변 양, 입술 마름, 축 처짐 같은 탈수 신호를 먼저 살펴보는 것이 중요해요. 물이나 수분 보충 음료를 조금씩 자주 먹이고, 반복 구토로 물도 못 먹거나 소변이 줄고 처지면 바로 진료를 받아야 해요."
  },
  {
    id: "virus-rsv",
    title: "RSV 정보",
    summary: "콧물, 기침, 쌕쌕거림이 심해지면 어린 영아는 더 주의 깊게 봐야 해요.",
    body: "RSV는 영유아에게 흔한 호흡기 바이러스예요. 처음에는 콧물과 기침처럼 시작할 수 있지만, 숨이 가빠 보이거나 갈비뼈가 들어가며 숨 쉬고 쌕쌕거림이 심해지면 바로 진료를 받아야 해요. 특히 어린 영아는 수유량이 줄거나 축 처지는지도 함께 확인해 주세요."
  },
  {
    id: "virus-flu",
    title: "독감 정보",
    summary: "고열, 처짐, 식욕 저하가 함께 오면 독감 가능성을 생각해 볼 수 있어요.",
    body: "독감은 갑자기 고열이 나고 아이가 많이 처지거나 몸살처럼 보일 수 있어요. 수분을 자주 먹이고 열과 컨디션을 기록해 두면 진료에 도움이 돼요. 고열이 오래가거나 호흡이 힘들어 보이고 먹는 양이 확 줄면 빠르게 진료를 받아야 해요."
  },
  {
    id: "stool-color",
    title: "응가 색깔로 보는 건강",
    summary: "노랑, 초록, 갈색은 흔할 수 있지만 흰색·검은색·붉은색은 확인이 필요해요.",
    body: "모유나 분유를 먹는 아기의 변은 노란색, 초록색, 갈색처럼 다양할 수 있어요. 다만 회색이나 흰색 변은 담즙 흐름 문제를 의심할 수 있고, 새까만 흑색 변이나 피가 섞인 붉은 변은 진료가 필요한 신호일 수 있어요. 평소와 다른 색이 반복되거나 아이 컨디션이 떨어지면 사진을 남기고 진료를 받아 보시는 것이 좋아요."
  }
];
const makeInviteCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const makeChildId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export default function App() {
  const [children, setChildren] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("babyChildren") || "[]");
    } catch {
      return [];
    }
  });
  const [selIdx,   setSelIdx]   = useState(0);
  const [tab,      setTab]      = useState("home");
  const [homeQuickTab, setHomeQuickTab] = useState("vaccines");
  // ???뚯??????ш끽維?????????野껊뿈??????썹땟??3嚥싳쉶瑗ч뇡癒?낄傭????ㅻ쿋??
  const [appName, setAppName] = useState(localStorage.getItem("babyAppName") || "우리아이 건강수첩");
  const [isEditingName, setIsEditingName] = useState(false);
  const [dentalDate, setDentalDate] = useState(localStorage.getItem('dentalDate') || "");
  const [nearbyMessage, setNearbyMessage] = useState("");
  const [clinicLoading, setClinicLoading] = useState(false);
  const [modal,    setModal]    = useState(null);
  const [newChild, setNewChild] = useState({name:"", birthdate:"", gender:"girl", avatar:getDefaultAvatar("girl")});
  const [newGrowth,setNewGrowth]= useState({date:"", weight:"", height:""});
  const [editingGrowthIndex, setEditingGrowthIndex] = useState(null);
  const [newSick, setNewSick] = useState({date:"", symptoms:"", temperature:"", hospital:"", medicine:"", medicineTaken:false, note:""});
  const [newMedication, setNewMedication] = useState({ name: "", dose: "", times: "10:00, 14:00, 18:00", note: "" });
  const [memoDraft, setMemoDraft] = useState("");
  const [editingMemoId, setEditingMemoId] = useState(null);
  const [editingChildId, setEditingChildId] = useState(null);
  const [notifs,   setNotifs]   = useState([]);
  const [openVaccineTip, setOpenVaccineTip] = useState(null);
  const [openContentId, setOpenContentId] = useState(null);
  const seasonalVirusRecommendation = getSeasonalVirusRecommendation();
  const [openEmergencyId, setOpenEmergencyId] = useState(null);
  const [notificationPermission, setNotificationPermission] = useState(() => typeof Notification !== "undefined" ? Notification.permission : "default");
  const [isPremium, setIsPremium] = useState(() => localStorage.getItem("babyPremium") === "true");
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ email: "", password: "", name: "" });
  const [authError, setAuthError] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [familyMeta, setFamilyMeta] = useState(null);
  const [memberRole, setMemberRole] = useState("owner");
  const [syncMessage, setSyncMessage] = useState("");

  const child = children[selIdx] || null;
  const monthlyGuideFeed = getMonthlyGuideFeed(child);
  const monthlyFeedBadgeText = child && ageInMonths(child.birthdate) < 24 ? `${Math.max(0, ageInMonths(child.birthdate))}개월차` : "";
  const medicationSchedules = child?.medications || [];
  const dueMedicationItems = getDueMedicationItems(child);
  const activeFamilyId = familyMeta?.id || user?.activeFamilyId || null;
  const cloudMode = Boolean(hasFirebase && user && activeFamilyId);
  const canEditFamily = !cloudMode || memberRole !== "viewer";

  useEffect(() => {
    if (!child) return;

    const notes = [];
    const days = ageInDays(child.birthdate);

    ALL_VACCINES.forEach((v) => {
      if (child.vaccinations.includes(v.id)) return;
      const diff = daysUntil(addWeeks(child.birthdate, v.weeks));
      if (diff >= 0 && diff <= 30) {
        notes.push({ type: "vaccine", label: `${v.name} ${v.round}`, days: diff, icon: "💉", color: "#5E8AA9" });
      }
      if (diff < 0 && diff >= -60) {
        notes.push({ type: "overdue", label: `${v.name} ${v.round} 지남`, days: diff, icon: "⚠️", color: "#FF4444" });
      }
    });

    SCREENINGS.forEach((s) => {
      if (child.screenings.includes(s.id)) return;
      const daysLeft = s.endDays - days;
      const started = days >= s.startDays;
      if (started && daysLeft >= 0 && daysLeft <= 60) {
        notes.push({ type: "screening", label: `검진 ${s.name}`, days: daysLeft, icon: "📋", color: "#4ECDC4" });
      }
      if (started && daysLeft < 0) {
        notes.push({ type: "overdue", label: `검진 ${s.name} 지남`, days: daysLeft, icon: "⏰", color: "#FF8C00" });
      }
    });

    const latestDental = [...(child.dentalRecords || [])].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    if (latestDental) {
      const nextDental = new Date(latestDental.date);
      nextDental.setDate(nextDental.getDate() + 90);
      const diff = daysUntil(nextDental);
      if (diff <= 45) {
        notes.push({ type: diff < 0 ? "overdue" : "dental", label: "불소 체크 시기", days: diff, icon: "🦷", color: diff < 0 ? "#C46A4A" : BEIGE.warning });
      }
    } else if (days >= 180) {
      notes.push({ type: "dental", label: "첫 불소 기록을 남겨 주세요", days: 0, icon: "🦷", color: BEIGE.warning });
    }

    if (days >= 120 && days < 160) {
      notes.push({ type: "ai", label: "4개월 시기예요 · 뒤집기 발달을 살펴보세요", days: 0, icon: "💡", color: "#7A9E9F" });
    }
    if (days >= 170 && days < 240) {
      notes.push({ type: "ai", label: "지금 시기 · 이유식 시작을 추천해요", days: 0, icon: "🥣", color: "#7A9E9F" });
    }
    if (days >= 150 && !latestDental) {
      notes.push({ type: "ai", label: "치아 나는 시기예요 · 불소 체크가 필요해요", days: 0, icon: "🦷", color: "#B78D65" });
    }

    getDueMedicationItems(child).slice(0, 4).forEach((item) => {
      notes.push({
        type: "medicine",
        label: `복약 알림 · ${item.name} ${formatClockLabel(item.time)}`,
        days: 0,
        icon: "💊",
        color: item.overdue ? "#D9822B" : "#5D84A6"
      });
    });

    notes.sort((a, b) => a.days - b.days);
    setNotifs(notes);
  }, [child, tab]);
  useEffect(() => {
    if (notificationPermission !== "granted") return undefined;
    const notifyMedicationDue = () => {
      const todayKey = getTodayKey();
      children.forEach((targetChild) => {
        (targetChild.medications || []).forEach((medication) => {
          (medication.times || []).forEach((time) => {
            if (isMedicationCheckedForDate(medication, time, todayKey)) return;
            const minutes = parseTimeToMinutes(time);
            if (minutes === null) return;
            const now = new Date();
            const currentMinutes = now.getHours() * 60 + now.getMinutes();
            if (currentMinutes < minutes || currentMinutes > minutes + 10) return;
            const noticeKey = `babyMedicationNotice:${targetChild.id}:${todayKey}:${medication.id}:${time}`;
            if (localStorage.getItem(noticeKey)) return;
            new Notification("복약 알림", {
              body: `${targetChild.name} · ${medication.name} ${medication.dose ? medication.dose + " " : ""}${formatClockLabel(time)}`,
            });
            localStorage.setItem(noticeKey, "done");
          });
        });
      });
    };
    notifyMedicationDue();
    const intervalId = window.setInterval(notifyMedicationDue, 60000);
    return () => window.clearInterval(intervalId);
  }, [children, notificationPermission]);

  useEffect(() => {
    if (!children.length) return;
    localStorage.setItem("babyChildren", JSON.stringify(children));
  }, [children]);

  useEffect(() => {
    if (dentalDate) localStorage.setItem("dentalDate", dentalDate);
  }, [dentalDate]);

  useEffect(() => {
    localStorage.setItem("babyPremium", String(isPremium));
  }, [isPremium]);

  useEffect(() => {
    if (!hasFirebase || !auth) return undefined;
    return onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError("");
      if (!nextUser || !db) {
        setFamilyMeta(null);
        setMemberRole("owner");
        return;
      }
      const userRef = doc(db, "users", nextUser.uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const data = userSnap.data();
        if (data.activeFamilyId) {
          setUser(current => current ? { ...current, activeFamilyId: data.activeFamilyId } : current);
        }
      } else {
        await setDoc(userRef, {
          uid: nextUser.uid,
          email: nextUser.email || "",
          displayName: nextUser.displayName || "",
          activeFamilyId: null,
          createdAt: serverTimestamp()
        });
      }
    });
  }, []);

  useEffect(() => {
    if (!cloudMode || !db || !activeFamilyId || !user) return undefined;
    const familyRef = doc(db, "families", activeFamilyId);
    const memberRef = doc(db, "families", activeFamilyId, "members", user.uid);
    const unsubFamily = onSnapshot(familyRef, (snap) => {
      if (snap.exists()) setFamilyMeta({ id: snap.id, ...snap.data() });
    });
    const unsubMember = onSnapshot(memberRef, (snap) => {
      if (snap.exists()) setMemberRole(snap.data().role || "editor");
    });
    const childrenRef = collection(db, "families", activeFamilyId, "children");
    const unsubChildren = onSnapshot(childrenRef, (snap) => {
      const remoteChildren = snap.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ko"));
      setChildren(remoteChildren);
      if (remoteChildren.length) setSelIdx((prev) => Math.min(prev, remoteChildren.length - 1));
    });
    return () => {
      unsubFamily();
      unsubMember();
      unsubChildren();
    };
  }, [cloudMode, activeFamilyId, user]);

  async function syncChildrenToCloud(prevChildren, nextChildren, targetFamilyId = activeFamilyId) {
    if (!db || !targetFamilyId) return;
    const prevIds = new Set((prevChildren || []).map((item) => String(item.id)));
    const nextIds = new Set((nextChildren || []).map((item) => String(item.id)));
    const batch = writeBatch(db);
    nextChildren.forEach((item) => {
      const childRef = doc(db, "families", targetFamilyId, "children", String(item.id));
      batch.set(childRef, item);
    });
    prevIds.forEach((id) => {
      if (!nextIds.has(id)) {
        batch.delete(doc(db, "families", targetFamilyId, "children", id));
      }
    });
    await batch.commit();
  }

  function applyChildrenUpdate(updater) {
    let nextChildrenRef = null;
    setChildren((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      nextChildrenRef = next;
      if (cloudMode) {
        syncChildrenToCloud(prev, next).catch(() => setSyncMessage("??醫딆쓧?????????????????ロ꺙??嚥????戮?뜪?壤굿??곸?? ???猷고?????ㅼ굡??"));
      }
      return next;
    });
    return nextChildrenRef;
  }

  async function handleEmailAuth() {
    if (!hasFirebase || !auth || !db) {
      setAuthError("Firebase ????쇰뮚???癲ル슢???ъ쒜筌믡굥夷???쎛 ????썹땟?㏓퉲?????ㅿ폎??? ?????ъ졒??⑤슢堉???? ?亦껋꼨援?? ????怨몄７?????녿뮝???ル튉??");
      return;
    }
    setAuthError("");
    try {
      if (authMode === "signup") {
        const credential = await createUserWithEmailAndPassword(auth, authForm.email, authForm.password);
        await setDoc(doc(db, "users", credential.user.uid), {
          uid: credential.user.uid,
          email: credential.user.email || authForm.email,
          displayName: authForm.name || "",
          activeFamilyId: null,
          createdAt: serverTimestamp()
        }, { merge: true });
      } else {
        await signInWithEmailAndPassword(auth, authForm.email, authForm.password);
      }
      setSyncMessage("?汝??吏???????쇰뮚???????썹땟???????");
    } catch (error) {
      setAuthError("?汝??吏????癲ル슢???ъ쒜??????⑤베鍮??癲ル슢캉????????녿뮝???ル튉??");
    }
  }

  async function handleGoogleLogin() {
    if (!hasFirebase || !auth || !googleProvider || !db) {
      setAuthError("Firebase ????쇰뮚???癲ル슢???ъ쒜筌믡굥夷???쎛 ????썹땟?㏓퉲?????ㅿ폎??? ?????ъ졒??⑤슢堉???? ?亦껋꼨援?? ????怨몄７?????녿뮝???ル튉??");
      return;
    }
    setAuthError("");
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await setDoc(doc(db, "users", result.user.uid), {
        uid: result.user.uid,
        email: result.user.email || "",
        displayName: result.user.displayName || "",
        activeFamilyId: null,
        createdAt: serverTimestamp()
      }, { merge: true });
      setSyncMessage("??? ?汝??吏???????쇰뮚???????썹땟???????");
    } catch (error) {
      setAuthError("??? ?汝??吏???嚥????戮?뜪?壤굿??곸?? ???猷고?????ㅼ굡??");
    }
  }

  async function handleCreateFamily() {
    if (!user || !db) {
      setSyncMessage("로그인 후 가족방을 만들 수 있어요.");
      return;
    }
    const familyId = doc(collection(db, "families")).id;
    const newFamily = {
      name: familyName.trim() || `${user.displayName || "우리 가족"} 가족방`,
      ownerUid: user.uid,
      inviteCodes: {
        editor: makeInviteCode(),
        viewer: makeInviteCode()
      },
      createdAt: serverTimestamp()
    };
    await setDoc(doc(db, "families", familyId), newFamily);
    await setDoc(doc(db, "families", familyId, "members", user.uid), {
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || authForm.name || "",
      role: "owner",
      joinedAt: serverTimestamp()
    });
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || authForm.name || "",
      activeFamilyId: familyId
    }, { merge: true });
    setUser((current) => current ? { ...current, activeFamilyId: familyId } : current);
    setFamilyMeta({ id: familyId, ...newFamily });
    setMemberRole("owner");
    setSyncMessage("媛議깅갑??留뚮뱾?덉뼱??");
    if (children.length) {
      await syncChildrenToCloud([], children, familyId);
      setSyncMessage("기존 아이 기록을 가족방으로 옮겼어요.");
    }
  }

  async function handleJoinFamily() {
    if (!user || !db || !inviteCodeInput.trim()) {
      setSyncMessage("珥덈? 肄붾뱶瑜??낅젰????李몄뿬??二쇱꽭??");
      return;
    }
    const code = inviteCodeInput.trim().toUpperCase();
    const editorQuery = query(collection(db, "families"), where("inviteCodes.editor", "==", code));
    const viewerQuery = query(collection(db, "families"), where("inviteCodes.viewer", "==", code));
    const [editorSnap, viewerSnap] = await Promise.all([getDocs(editorQuery), getDocs(viewerQuery)]);
    const match = !editorSnap.empty ? { snap: editorSnap.docs[0], role: "editor" } : !viewerSnap.empty ? { snap: viewerSnap.docs[0], role: "viewer" } : null;
    if (!match) {
      setSyncMessage("珥덈? 肄붾뱶瑜?李얠? 紐삵뻽?댁슂.");
      return;
    }
    const familyId = match.snap.id;
    await setDoc(doc(db, "families", familyId, "members", user.uid), {
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || authForm.name || "",
      role: match.role,
      joinedAt: serverTimestamp()
    }, { merge: true });
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || authForm.name || "",
      activeFamilyId: familyId
    }, { merge: true });
    setUser((current) => current ? { ...current, activeFamilyId: familyId } : current);
    setSyncMessage(`${match.role === "viewer" ? "蹂닿린 ?꾩슜" : "怨듬룞 ?몄쭛"} 沅뚰븳?쇰줈 媛議깅갑??李몄뿬?덉뼱??`);
  }

  async function handleCopyInvite(role) {
    const code = familyMeta?.inviteCodes?.[role];
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setSyncMessage(`${role === "viewer" ? "蹂닿린 ?꾩슜" : "怨듬룞 ?몄쭛"} 珥덈? 肄붾뱶瑜?蹂듭궗?덉뼱??`);
    } catch {
      setSyncMessage(`珥덈? 肄붾뱶: ${code}`);
    }
  }

  async function handleLogout() {
    if (!auth) return;
    await signOut(auth);
    setFamilyMeta(null);
    setMemberRole("owner");
    setSyncMessage("?汝??吏?????썹땟?????⑥ろ맖??");
  }

  function handleAddChild() {
    if (!canEditFamily) return;
    if (!newChild.name.trim() || !newChild.birthdate) return;
    if (editingChildId) {
      applyChildrenUpdate(p => p.map(c => c.id !== editingChildId ? c : {
        ...c,
        name: newChild.name.trim(),
        birthdate: newChild.birthdate,
        gender: newChild.gender,
        avatar: newChild.avatar || getDefaultAvatar(newChild.gender)
      }));
      setEditingChildId(null);
      setNewChild({name:"", birthdate:"", gender:"girl", avatar:getDefaultAvatar("girl")});
      setModal(null);
      return;
    }
    const idx    = children.length % CHILD_COLORS.length;
    const emojis = newChild.gender === "girl" ? GIRL_EMOJI : BOY_EMOJI;
    const c = {
      id: makeChildId(), name: newChild.name.trim(), birthdate: newChild.birthdate,
      gender: newChild.gender, emoji: emojis[Math.floor(Math.random() * emojis.length)],
      color: CHILD_COLORS[idx], avatar: newChild.avatar || getDefaultAvatar(newChild.gender), vaccinations: [], screenings: [], growth: [], dentalRecords: [], notes: [], sickRecords: [], medications: []
    };
    applyChildrenUpdate(p => [...p, c]);
    setSelIdx(children.length);
    setNewChild({name:"", birthdate:"", gender:"girl", avatar:getDefaultAvatar("girl")});
    setModal(null); setTab("home");
  }

  function openChildEditor(targetChild) {
    setEditingChildId(targetChild.id);
    setNewChild({
      name: targetChild.name || "",
      birthdate: targetChild.birthdate || "",
      gender: targetChild.gender || "girl",
      avatar: targetChild.avatar || getDefaultAvatar(targetChild.gender || "girl")
    });
    setModal("addChild");
  }

  function openAddChildModal() {
    if (!canEditFamily) return;
    setEditingChildId(null);
    setNewChild({name:"", birthdate:"", gender:"girl", avatar:getDefaultAvatar("girl")});
    setModal("addChild");
  }

  function handleAddGrowth() {
    if (!canEditFamily) return;
    if (!newGrowth.date || (!newGrowth.weight && !newGrowth.height)) return;
    applyChildrenUpdate(p => p.map((c,i) => {
      if (i !== selIdx) return c;
      const nextEntry = {
        date: newGrowth.date,
        weight: parseFloat(newGrowth.weight) || null,
        height: parseFloat(newGrowth.height) || null
      };
      const nextGrowth = editingGrowthIndex !== null
        ? c.growth.map((item, idx) => idx === editingGrowthIndex ? nextEntry : item)
        : [...c.growth, nextEntry];
      return {
        ...c,
        growth: nextGrowth.sort((a,b) => new Date(a.date) - new Date(b.date))
      };
    }));
    setNewGrowth({date:"", weight:"", height:""});
    setEditingGrowthIndex(null);
    setModal(null);
  }

  function openGrowthEditor(record = null, index = null) {
    if (record) {
      setNewGrowth({
        date: record.date || new Date().toISOString().slice(0,10),
        weight: record.weight ?? "",
        height: record.height ?? ""
      });
      setEditingGrowthIndex(index);
    } else {
      setNewGrowth({date:new Date().toISOString().slice(0,10),weight:"",height:""});
      setEditingGrowthIndex(null);
    }
    setModal("addGrowth");
  }

  function openSickModal(record = null) {
    setNewSick(record ? {
      date: record.date || "",
      symptoms: record.symptoms || "",
      temperature: record.temperature || "",
      hospital: record.hospital || "",
      medicine: record.medicine || "",
      medicineTaken: !!record.medicineTaken,
      note: record.note || ""
    } : {
      date: new Date().toISOString().slice(0,10),
      symptoms: "",
      temperature: "",
      hospital: "",
      medicine: "",
      medicineTaken: false,
      note: ""
    });
    setModal("addSick");
  }

  function handleAddSickRecord() {
    if (!canEditFamily || !child || !newSick.date || !newSick.symptoms.trim()) return;
    const record = {
      id: Date.now(),
      date: newSick.date,
      symptoms: newSick.symptoms.trim(),
      temperature: newSick.temperature.trim(),
      hospital: newSick.hospital.trim(),
      medicine: newSick.medicine.trim(),
      medicineTaken: !!newSick.medicineTaken,
      note: newSick.note.trim(),
      author: user?.displayName || user?.email || "보호자"
    };
    applyChildrenUpdate(p => p.map((c,i) => i !== selIdx ? c : {
      ...c,
      sickRecords: [...(c.sickRecords || []), record].sort((a,b) => new Date(b.date) - new Date(a.date))
    }));
    setNewSick({date:"", symptoms:"", temperature:"", hospital:"", medicine:"", medicineTaken:false, note:""});
    setModal(null);
  }

  function handleAddDentalRecord() {
    if (!canEditFamily) return;
    if (!dentalDate || !child) return;
    const record = {
      id: Date.now(),
      date: dentalDate,
      nextDate: fmt(new Date(new Date(dentalDate).setDate(new Date(dentalDate).getDate() + 90)))
    };
    applyChildrenUpdate(p => p.map((c,i) => i !== selIdx ? c : {
      ...c,
      dentalRecords: [...(c.dentalRecords || []), record].sort((a,b) => new Date(a.date) - new Date(b.date))
    }));
    setDentalDate("");
  }

  function openMemoEditor(note = null) {
    setEditingMemoId(note?.id || null);
    setMemoDraft(note?.text || "");
    setModal("memo");
  }

  function handleSaveMemo() {
    if (!canEditFamily) return;
    if (!child || !memoDraft.trim()) return;
    const text = memoDraft.trim();
    applyChildrenUpdate(p => p.map((c, i) => {
      if (i !== selIdx) return c;
      const notes = c.notes || [];
      if (editingMemoId) {
        return {
          ...c,
          notes: notes.map(note => note.id === editingMemoId ? { ...note, text } : note)
        };
      }
      return {
        ...c,
        notes: [...notes, { id: Date.now(), text }]
      };
    }));
    setMemoDraft("");
    setEditingMemoId(null);
    setModal(null);
  }

  function handleSaveMedication() {
    if (!canEditFamily) return;
    if (!child || !newMedication.name.trim()) return;
    const times = normalizeMedicationTimes(newMedication.times);
    if (!times.length) {
      window.alert("복약 시간을 10:00, 14:00처럼 입력해 주세요.");
      return;
    }
    const medication = {
      id: Date.now(),
      name: newMedication.name.trim(),
      dose: newMedication.dose.trim(),
      times,
      note: newMedication.note.trim(),
      checks: {}
    };
    applyChildrenUpdate((prev) => prev.map((item, index) => index !== selIdx ? item : {
      ...item,
      medications: [...(item.medications || []), medication]
    }));
    setNewMedication({ name: "", dose: "", times: "10:00, 14:00, 18:00", note: "" });
    setModal(null);
  }

  function toggleMedicationCheck(medicationId, time) {
    if (!canEditFamily) return;
    const todayKey = getTodayKey();
    applyChildrenUpdate((prev) => prev.map((item, index) => {
      if (index !== selIdx) return item;
      return {
        ...item,
        medications: (item.medications || []).map((medication) => {
          if (medication.id !== medicationId) return medication;
          const checks = { ...(medication.checks || {}) };
          const current = new Set(checks[todayKey] || []);
          if (current.has(time)) {
            current.delete(time);
          } else {
            current.add(time);
          }
          checks[todayKey] = Array.from(current).sort((a, b) => parseTimeToMinutes(a) - parseTimeToMinutes(b));
          return { ...medication, checks };
        })
      };
    }));
  }

  function removeMedication(medicationId) {
    if (!canEditFamily) return;
    applyChildrenUpdate((prev) => prev.map((item, index) => index !== selIdx ? item : {
      ...item,
      medications: (item.medications || []).filter((medication) => medication.id !== medicationId)
    }));
  }

  function handleNearbyPediatrics() {
    const fallbackUrl = "https://www.google.com/maps/search/소아과";
    if (!navigator.geolocation) {
      window.open(fallbackUrl, "_blank", "noopener,noreferrer");
      setNearbyMessage("이 기기에서는 위치 기능을 사용할 수 없어 일반 소아과 검색으로 열었어요.");
      return;
    }
    if (!window.isSecureContext) {
      window.open(fallbackUrl, "_blank", "noopener,noreferrer");
      setNearbyMessage("모바일에서는 보안 주소(https 또는 localhost)에서만 위치 권한이 동작할 수 있어요. 일반 소아과 검색으로 열었어요.");
      return;
    }
    setClinicLoading(true);
    setNearbyMessage("현재 위치를 확인해서 가까운 소아과를 찾고 있어요...");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const url = `https://www.google.com/maps/search/%EC%86%8C%EC%95%84%EA%B3%BC/@${coords.latitude},${coords.longitude},15z`;
        window.open(url, "_blank", "noopener,noreferrer");
        setClinicLoading(false);
        setNearbyMessage("가까운 소아과 지도를 새 창으로 열었어요. 병원 정보와 후기, 평점을 함께 확인해 보세요.");
      },
      () => {
        setClinicLoading(false);
        window.open(fallbackUrl, "_blank", "noopener,noreferrer");
        setNearbyMessage("위치 권한이 꺼져 있거나 모바일 브라우저에서 차단되었어요. 일반 소아과 검색으로 열었어요.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handleEnableNotifications() {
    if (typeof Notification === "undefined") {
      setNearbyMessage("이 기기에서는 브라우저 알림을 지원하지 않아요.");
      return;
    }
    Notification.requestPermission().then(permission => {
      setNotificationPermission(permission);
      if (permission === "granted") {
        new Notification("우리아이 건강수첩", {
          body: child ? `${child.name} 일정 알림을 받을 수 있어요.` : "건강 알림이 켜져 있어요."
        });
      }
    });
  }

  function handleSavePdf() {
    if (!isPremium) {
      setModal("premium");
      return;
    }
    window.print();
  }

  function toggleVaccine(id) {
    if (!canEditFamily) return;
    applyChildrenUpdate(p => p.map((c,i) => i !== selIdx ? c : {
      ...c, vaccinations: c.vaccinations.includes(id)
        ? c.vaccinations.filter(x => x !== id)
        : [...c.vaccinations, id]
    }));
  }
  function toggleScreening(id) {
    if (!canEditFamily) return;
    applyChildrenUpdate(p => p.map((c,i) => i !== selIdx ? c : {
      ...c, screenings: c.screenings.includes(id)
        ? c.screenings.filter(x => x !== id)
        : [...c.screenings, id]
    }));
  }

  const done  = child ? child.vaccinations.length : 0;
  const total = ALL_VACCINES.length;
  const pct   = Math.round((done / total) * 100);
  const cc    = child?.color || BEIGE.primary;
  const latestDental = child?.dentalRecords?.length ? [...child.dentalRecords].sort((a,b) => new Date(b.date) - new Date(a.date))[0] : null;
  const growthSorted = child?.growth?.length ? [...child.growth].sort((a,b) => new Date(a.date) - new Date(b.date)) : [];
  const weightRecords = growthSorted.filter(g => g.weight);
  const heightRecords = growthSorted.filter(g => g.height);
  const latestWeight = weightRecords[weightRecords.length - 1] || null;
  const latestHeight = heightRecords[heightRecords.length - 1] || null;
  const previousWeight = weightRecords[weightRecords.length - 2] || null;
  const previousHeight = heightRecords[heightRecords.length - 2] || null;
  const renderLineChart = (records, valueKey, title, colors) => {
    if (records.length < 2) return null;
    const width = 320;
    const height = 140;
    const paddingX = 14;
    const paddingTop = 14;
    const paddingBottom = 28;
    const values = records.map((item) => Number(item[valueKey]));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = Math.max(max - min, 1);
    const usableWidth = width - paddingX * 2;
    const usableHeight = height - paddingTop - paddingBottom;
    const stepX = records.length === 1 ? usableWidth / 2 : usableWidth / (records.length - 1);
    const points = records.map((item, index) => {
      const value = Number(item[valueKey]);
      const x = paddingX + stepX * index;
      const y = paddingTop + (max - value) / range * usableHeight;
      return { x, y, value, label: fmt(item.date).slice(5) };
    });
    const linePath = points.map((point, index) => (index === 0 ? "M" : "L") + point.x + " " + point.y).join(" ");
    const guideLines = [0, 0.5, 1].map((ratio) => {
      const y = paddingTop + usableHeight * ratio;
      return { y, label: Math.round(max - range * ratio) };
    });

    return (
      <div style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:16,marginBottom:12}}>
        <div style={{fontSize:13,fontWeight:900,color:BEIGE.text,marginBottom:10}}>{title}</div>
        <div style={{background:"#F8FBFF",borderRadius:16,padding:"12px 10px 10px",border:"1px solid #E5EEF7"}}>
          <svg viewBox={"0 0 " + width + " " + height} style={{width:"100%",height:150,display:"block"}}>
            {guideLines.map((line, index) => (
              <g key={index}>
                <line x1={paddingX} y1={line.y} x2={width - paddingX} y2={line.y} stroke="#DCE7F2" strokeDasharray="4 4" strokeWidth="1" />
                <text x={width - paddingX} y={line.y - 4} textAnchor="end" fontSize="9" fill="#9AA9B8">{line.label}</text>
              </g>
            ))}
            <path d={linePath} fill="none" stroke={colors.line} strokeWidth="3" strokeDasharray="6 5" strokeLinecap="round" strokeLinejoin="round" />
            {points.map((point, index) => (
              <g key={index}>
                <circle cx={point.x} cy={point.y} r="5" fill={colors.dot} stroke="#fff" strokeWidth="2" />
                <text x={point.x} y={point.y - 10} textAnchor="middle" fontSize="9" fontWeight="700" fill={colors.line}>{point.value}</text>
                <text x={point.x} y={height - 8} textAnchor="middle" fontSize="8" fill="#8E9CAB">{point.label}</text>
              </g>
            ))}
          </svg>
        </div>
      </div>
    );
  };
  const avgWeight = child ? getWeightAverage(ageInMonths(child.birthdate)) : null;
  const avgHeight = child ? getHeightAverage(ageInMonths(child.birthdate)) : null;
  const weightDiff = latestWeight && avgWeight ? Number((latestWeight.weight - avgWeight).toFixed(1)) : null;
  const weightTrend = latestWeight && previousWeight ? Number((latestWeight.weight - previousWeight.weight).toFixed(1)) : null;
  const heightTrend = latestHeight && previousHeight ? Number((latestHeight.height - previousHeight.height).toFixed(1)) : null;
  const weightPercentDiff = latestWeight && avgWeight ? getPercentDiff(latestWeight.weight, avgWeight) : null;
  const heightPercentDiff = latestHeight && avgHeight ? getPercentDiff(latestHeight.height, avgHeight) : null;
  const weightStatus = getGrowthStatusLabel(weightPercentDiff);
  const heightStatus = getGrowthStatusLabel(heightPercentDiff);
  const sickRecords = child?.sickRecords?.length ? [...child.sickRecords].sort((a,b) => new Date(b.date) - new Date(a.date)) : [];
  const latestSick = getLatestSickRecord(child);

  return (
    <div translate="no" lang="ko" className="notranslate" style={{fontFamily:"'Noto Sans KR','Apple SD Gothic Neo',sans-serif", background:BEIGE.appBg, color:BEIGE.text, minHeight:"100vh", maxWidth:430, margin:"0 auto", position:"relative", paddingBottom:80}}>

      <style>{`.hide-scrollbar::-webkit-scrollbar{display:none;}`}</style>
      {/* ???? ????怨좊?????? */}
      {children.length === 0 && (
        <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",minHeight:"100vh",padding:32,textAlign:"center"}}>
          <img src={BABY_LOGO} alt="아기 건강수첩" style={{width:130,height:130,borderRadius:"50%",objectFit:"cover",marginBottom:16,boxShadow:"0 8px 32px rgba(255,143,171,0.35)"}} />
          <div style={{fontSize:26,fontWeight:900,color:"#5E8AA9",marginBottom:8}}>우리아이 건강수첩</div>
          <div style={{fontSize:15,color:"#777",lineHeight:1.8,marginBottom:12}}>아이를 등록하면 성장기록, 접종, 검진, 메모를 한곳에서 관리할 수 있어요.</div>
          <div style={{display:"flex",flexDirection:"column",gap:10,marginBottom:36,width:"100%"}}>
            {[{icon:"💉",text:"예방접종일정,영유아검진일정 알림관리"},{icon:"📋",text:"우리아이 증상,일정 가족,시터와 공유 기능"},{icon:"📏",text:"키와 몸무게 성장기록 관리"},{icon:"📝",text:"메모와 건강상태 기록"}].map(f => (
              <div key={f.icon} style={{background:"#fff",borderRadius:14,padding:"12px 16px",display:"flex",alignItems:"center",gap:10,boxShadow:"0 2px 10px rgba(0,0,0,0.05)"}}>
                <span style={{fontSize:22}}>{f.icon}</span>
                <span style={{fontSize:14,fontWeight:700,color:"#555"}}>{f.text}</span>
              </div>
            ))}
          </div>
          <button onClick={openAddChildModal} style={{background:"linear-gradient(135deg,#83AFCB,#B8D3E5)",border:"none",borderRadius:24,padding:"16px 44px",fontSize:17,fontWeight:900,color:"#fff",cursor:"pointer",boxShadow:"0 8px 24px rgba(255,143,171,0.4)"}}>
            + 우리 아이 등록하기
          </button>
        </div>
      )}

      {/* 헤더 */}
      {children.length > 0 && (
        <div>
          <div className="hide-scrollbar" style={{background:`linear-gradient(135deg,${cc},${BEIGE.accent})`,padding:"18px 10px 10px",position:"relative",overflow:"hidden"}}>
            <div style={{position:"absolute",top:-34,right:-16,width:150,height:150,background:"rgba(255,255,255,0.12)",borderRadius:"50%"}} />
            <div style={{position:"absolute",bottom:-46,left:-26,width:136,height:136,background:"rgba(255,255,255,0.08)",borderRadius:"50%"}} />

            <div style={{display:"flex",justifyContent:"center",alignItems:"center",position:"relative",marginBottom:12,padding:"0 52px"}}>
              <button onClick={() => setIsEditingName(true)} style={{background:"none",border:"none",padding:0,color:"#fff",fontSize:16,fontWeight:900,cursor:"pointer",display:"flex",alignItems:"center",gap:10,maxWidth:"100%"}}>
                {isEditingName ? (
                  <input
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    onBlur={() => { setIsEditingName(false); localStorage.setItem("babyAppName", appName); }}
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    translate="no"
                    lang="ko"
                    style={{fontSize:16,fontWeight:900,color:"#fff",border:"none",borderBottom:"2px solid rgba(255,255,255,0.72)",outline:"none",background:"transparent",minWidth:160,textAlign:"center",maxWidth:"100%"}}
                    autoFocus
                  />
                ) : (
                  <>
                    <span style={{whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{appName}</span>
                    <span style={{opacity:0.5}}>|</span>
                  </>
                )}
              </button>
              <button onClick={() => setModal("menu")} aria-label="메뉴 열기" style={{position:"absolute",right:0,top:"50%",transform:"translateY(-50%)",background:"rgba(255,255,255,0.18)",border:"1.5px solid rgba(255,255,255,0.36)",borderRadius:"50%",width:56,height:56,cursor:"pointer",fontSize:26,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 6px 18px rgba(0,0,0,0.08)"}}>
                ☰
                {notifs.length > 0 && <span style={{position:"absolute",top:6,right:6,width:12,height:12,background:"#FF7B7B",borderRadius:"50%",border:"2px solid #fff"}} />}
              </button>
            </div>

            <div style={{display:"flex",alignItems:"center",gap:12,position:"relative",zIndex:1,marginBottom:14}}>
              <div style={{position:"relative",width:126,height:126,flexShrink:0}}>
                <div style={{width:"100%",height:"100%",borderRadius:"50%",background:"rgba(255,255,255,0.92)",display:"flex",alignItems:"center",justifyContent:"center",overflow:"hidden",border:"3px solid rgba(255,255,255,0.76)",boxShadow:"0 8px 22px rgba(78,63,41,0.14)"}}>
                  <img src={getDisplayedAvatar(child)} alt="baby avatar" style={{width:"100%",height:"100%",objectFit:"cover"}} />
                </div>
              </div>

              <div style={{flex:1,minWidth:0,paddingTop:8}}>
                <div style={{fontSize:17,fontWeight:900,color:"#fff",lineHeight:1.22,wordBreak:"keep-all",marginBottom:8}}>{child?.name}</div>
                <div style={{display:"inline-block",fontSize:12,fontWeight:900,color:"#fff",background:"rgba(140,117,87,0.42)",padding:"4px 8px",borderRadius:6,marginBottom:10}}>{child ? ageTextPrecise(child.birthdate) : ""}</div>
                <button
                  onClick={() => openMemoEditor((child?.notes || [])[child?.notes?.length - 1] || null)}
                  style={{width:"100%",background:"#fff",border:"none",borderRadius:18,padding:"12px 14px",textAlign:"left",boxShadow:"0 8px 20px rgba(94,82,64,0.12)",cursor:"pointer"}}
                >
                  <div style={{fontSize:12,fontWeight:900,color:"#2F241D",marginBottom:6}}>오늘 특이사항</div>
                  <div style={{fontSize:12,color:"#6F6257",lineHeight:1.45,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{((child?.notes?.length ? (child.notes[child.notes.length - 1]?.text || "").trim() : "") || "메모를 입력하세요.")}</div>
                </button>
              </div>
            </div>

            <div style={{position:"relative",zIndex:1,width:"100%"}}>
              <div style={{fontSize:12,fontWeight:800,color:"rgba(255,255,255,0.88)",marginBottom:8,paddingLeft:2}}>아기 정보</div>
              <div className="hide-scrollbar" style={{display:"block",overflowX:"scroll",overflowY:"hidden",paddingBottom:2,paddingRight:10,scrollbarWidth:"none",msOverflowStyle:"none",WebkitOverflowScrolling:"touch",touchAction:"pan-x",overscrollBehaviorX:"contain",scrollSnapType:"x proximity",width:"100%"}}>
                <div style={{display:"flex",alignItems:"stretch",gap:8,width:"max-content",paddingRight:24}}>
                  <button onClick={openAddChildModal} style={{minWidth:82,height:44,background:"rgba(255,255,255,0.12)",border:"2px solid rgba(255,255,255,0.58)",borderRadius:16,padding:"0 14px",color:"#fff",fontWeight:900,fontSize:12,cursor:"pointer",whiteSpace:"nowrap",flexShrink:0,boxShadow:"inset 0 0 0 1px rgba(255,255,255,0.15)",scrollSnapAlign:"start"}}>+ 추가</button>
                  {children.map((c, i) => (
                    <button
                      key={c.id}
                      onClick={() => { setSelIdx(i); setTab("home"); }}
                      style={{background:i===selIdx?"#fff":"rgba(255,255,255,0.22)",border:"none",borderRadius:16,padding:"7px 10px",display:"flex",alignItems:"center",gap:8,cursor:"pointer",whiteSpace:"nowrap",flexShrink:0,boxShadow:i===selIdx?"0 4px 14px rgba(0,0,0,0.10)":"none",minWidth:96,height:44,scrollSnapAlign:"start"}}
                    >
                      <img src={getDisplayedAvatar(c)} alt={c.name} style={{width:22,height:22,borderRadius:"50%",objectFit:"cover",border:"1.5px solid rgba(255,255,255,0.45)",flexShrink:0,background:"rgba(255,255,255,0.9)"}} />
                      <div style={{textAlign:"left"}}>
                        <div style={{fontSize:11,fontWeight:800,color:i===selIdx?c.color:"#fff",lineHeight:1.1,marginBottom:2,maxWidth:52,overflow:"hidden",textOverflow:"ellipsis"}}>{c.name}</div>
                        <div style={{fontSize:9,color:i===selIdx?BEIGE.subtext:"rgba(255,255,255,0.85)",lineHeight:1.1,maxWidth:58,overflow:"hidden",textOverflow:"ellipsis"}}>{ageText(c.birthdate)}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="hide-scrollbar" style={{display:"flex",gap:4,overflowX:"auto",margin:"14px 16px 0",background:BEIGE.card,border:"1px solid " + BEIGE.line,borderRadius:18,padding:5,boxShadow:"0 2px 12px rgba(79,121,153,0.10)",scrollbarWidth:"none",msOverflowStyle:"none",alignItems:"stretch"}}>
            {[
              { key:"home", label:"홈" },
              { key:"vaccines", label:"접종" },
              { key:"screening", label:"검진" },
              { key:"growth", label:"성장" },
              { key:"care", label:"증상기록" },
              { key:"emergency", label:"응급·정보" },
              { key:"clinic", label:"병원" },
            ].map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                style={{minWidth:t.key==="care"?88:72,padding:"11px 10px",border:"none",borderRadius:13,background:tab===t.key?("linear-gradient(135deg," + cc + "," + BEIGE.accent + ")"):"transparent",color:tab===t.key?"#fff":BEIGE.subtext,fontWeight:800,fontSize:11.5,cursor:"pointer",flexShrink:0,lineHeight:1.1,textAlign:"center",display:"flex",alignItems:"center",justifyContent:"center"}}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div style={{padding:"14px 16px 20px"}}>
            {tab === "home" && child && (
              <div>
{monthlyGuideFeed.length > 0 && (
                <div style={{background:"#F7FBFF",border:"1px solid #D8E7F5",borderRadius:22,padding:12,boxShadow:"0 6px 18px rgba(126,169,196,0.10)",marginBottom:14}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12,marginBottom:12,padding:"2px 2px 0"}}>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:15,fontWeight:900,color:"#294A68",letterSpacing:"-0.01em"}}>월령별 맞춤 피드</div>
                      <div style={{fontSize:12,color:"#7E93A8",marginTop:4,lineHeight:1.68,wordBreak:"keep-all",overflowWrap:"break-word"}}>지금 시기에 맞는 짧은 육아 가이드를 바로 확인해 보세요.</div>
                    </div>
                    <div style={{fontSize:12,fontWeight:900,color:"#4D83B3",background:"#fff",border:"1px solid #CFE2F5",borderRadius:999,padding:"7px 12px",whiteSpace:"nowrap",boxShadow:"0 2px 8px rgba(122,158,159,0.08)"}}>{monthlyFeedBadgeText}</div>
                  </div>
                  <div style={{display:"grid",gap:12}}>
                    {monthlyGuideFeed.map((item) => (
                      <div key={item.id} style={{background:"#fff",borderRadius:18,padding:"14px 16px",border:"1px solid #CFE0F1",boxShadow:"0 2px 8px rgba(126,169,196,0.06)"}}>
                        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
                          <div style={{fontSize:19,lineHeight:1}}>{item.icon}</div>
                          <div style={{fontSize:14,fontWeight:900,color:"#2C4A66",wordBreak:"keep-all"}}>{item.title}</div>
                        </div>
                        <div style={{fontSize:12,color:"#748AA0",lineHeight:1.7,wordBreak:"keep-all",overflowWrap:"break-word"}}>{item.body}</div>
                      </div>
                    ))}
                  </div>
                </div>
                )}

                <div style={{display:"grid",gap:12,marginBottom:14}}>
                  <div style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:20,padding:16,boxShadow:"0 2px 10px rgba(79,121,153,0.10)"}}>
                    <div style={{display:"flex",flexDirection:"column",alignItems:"stretch",gap:10,marginBottom:8}}>
                      <div>
                        <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>가족 공유</div>
                        <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4,lineHeight:1.72,wordBreak:"keep-all",overflowWrap:"break-word"}}>
                          {familyMeta ? familyMeta.name + " · " + formatFamilyRole(memberRole) : "엄마, 아빠, 가족과 아이 기록을 함께 볼 수 있어요."}
                        </div>
                      </div>
                      <button onClick={() => setModal("settings")} style={{alignSelf:"flex-end",background:familyMeta ? "#EDF4FA" : "#EAF3FB",border:"none",borderRadius:12,padding:"8px 12px",fontSize:12,fontWeight:800,color:familyMeta ? "#6F8FA9" : "#5D84A6",cursor:"pointer",whiteSpace:"nowrap"}}>
                        {familyMeta ? "가족 설정" : "가족 연결"}
                      </button>
                    </div>
                    {familyMeta && (
                      <div style={{fontSize:11,color:BEIGE.primaryDark,background:BEIGE.cardSoft,borderRadius:12,padding:"9px 10px",lineHeight:1.7,wordBreak:"keep-all",overflowWrap:"break-word"}}>
                        초대 코드를 공유하면 보호자와 베이비시터가 같은 기록을 함께 확인할 수 있어요.
                      </div>
                    )}
                  </div>

                  <div style={{background:"linear-gradient(135deg,#FFF8F0,#F4E5D3)",border:"1.5px solid " + BEIGE.accent,borderRadius:20,padding:16,boxShadow:"0 4px 14px rgba(79,121,153,0.12)"}}>
                    <div style={{display:"flex",flexDirection:"column",alignItems:"stretch",gap:10,marginBottom:12}}>
                      <div>
                        <div style={{display:"inline-flex",alignItems:"center",gap:6,fontSize:11,fontWeight:900,color:BEIGE.primaryDark,background:"rgba(255,255,255,0.75)",border:"1px solid " + BEIGE.line,borderRadius:999,padding:"5px 10px",marginBottom:8}}>내주변 소아과</div>
                        <div style={{fontSize:15,fontWeight:900,color:BEIGE.text}}>우리동네 소아과 추천</div>
                        <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4,lineHeight:1.72,wordBreak:"keep-all",overflowWrap:"break-word"}}>위치 기반으로 가까운 소아과를 지도로 찾고 병원 정보와 후기, 평점까지 바로 확인할 수 있어요.</div>
                      </div>
                      <button onClick={handleNearbyPediatrics} disabled={clinicLoading} style={{alignSelf:"flex-end",background:"linear-gradient(135deg," + BEIGE.primary + "," + BEIGE.accent + ")",border:"none",borderRadius:14,padding:"10px 14px",color:"#fff",fontWeight:800,fontSize:12,cursor:"pointer",whiteSpace:"nowrap",opacity:clinicLoading ? 0.7 : 1,boxShadow:"0 6px 14px rgba(126,169,196,0.26)"}}>
                        {clinicLoading ? "찾는 중..." : "지도로 찾아보기"}
                      </button>
                    </div>
                    {nearbyMessage && <div style={{fontSize:12,color:BEIGE.primaryDark,background:"rgba(255,255,255,0.76)",border:"1px solid " + BEIGE.line,borderRadius:12,padding:"10px 12px",lineHeight:1.7,wordBreak:"keep-all",overflowWrap:"break-word"}}>{nearbyMessage}</div>}
                  </div>
                </div>

                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10,gap:12}}>
                  <div style={{fontSize:22,fontWeight:900,color:"#4B3728",lineHeight:1,textTransform:"lowercase"}}>memo</div>
                  <button onClick={() => openMemoEditor()} style={{width:34,height:34,borderRadius:"50%",border:"none",background:"#7EA9C4",color:"#fff",fontSize:22,lineHeight:1,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>+</button>
                </div>
                <div className="hide-scrollbar" style={{display:"flex",gap:10,overflowX:"auto",paddingBottom:4,scrollbarWidth:"none",msOverflowStyle:"none"}}>
                  {(child.notes || []).map((note) => (
                    <button key={note.id} onClick={() => openMemoEditor(note)} style={{minWidth:180,height:58,background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:20,padding:"0 16px",boxShadow:"0 4px 12px rgba(79,121,153,0.10)",cursor:"pointer",textAlign:"left",display:"flex",alignItems:"center",justifyContent:"flex-start",flexShrink:0}}>
                      <div style={{fontSize:13,fontWeight:800,color:BEIGE.text,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{(note.text || "").trim() || "메모를 입력하세요."}</div>
                    </button>
                  ))}
                  {!(child.notes || []).length && (
                    <button onClick={() => openMemoEditor()} style={{minWidth:180,height:58,background:"rgba(255,255,255,0.76)",border:"1px dashed " + BEIGE.accent,borderRadius:20,padding:"0 16px",cursor:"pointer",textAlign:"left",display:"flex",alignItems:"center",justifyContent:"flex-start",flexShrink:0}}>
                      <div style={{fontSize:13,fontWeight:800,color:BEIGE.subtext,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>메모를 입력하세요.</div>
                    </button>
                  )}
                </div>

                <div style={{marginTop:14,background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:22,padding:16,boxShadow:"0 4px 14px rgba(79,121,153,0.10)"}}>
                  <div className="hide-scrollbar" style={{display:"flex",gap:8,marginBottom:14,overflowX:"auto",scrollbarWidth:"none",msOverflowStyle:"none"}}>
                    {[
                      { key:"vaccines", label:"접종현황" },
                      { key:"upcoming", label:"예정" },
                    ].map((item) => (
                      <button key={item.key} onClick={() => setHomeQuickTab(item.key)} style={{border:"none",borderRadius:999,padding:"8px 12px",fontSize:12,fontWeight:800,cursor:"pointer",background:homeQuickTab === item.key ? "#7A9E9F" : "#F3F4F6",color:homeQuickTab === item.key ? "#fff" : BEIGE.subtext,whiteSpace:"nowrap"}}>
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {homeQuickTab === "vaccines" && (
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                      <div style={{background:"#F5F9FF",borderRadius:16,padding:14}}>
                        <div style={{fontSize:12,fontWeight:800,color:BEIGE.subtext,marginBottom:6}}>접종 현황</div>
                        <div style={{fontSize:20,fontWeight:900,color:BEIGE.text}}>{child.vaccinations.length}/{ALL_VACCINES.length}</div>
                      </div>
                      <div style={{background:"#F5F9FF",borderRadius:16,padding:14}}>
                        <div style={{fontSize:12,fontWeight:800,color:BEIGE.subtext,marginBottom:6}}>검진 현황</div>
                        <div style={{fontSize:20,fontWeight:900,color:BEIGE.text}}>{child.screenings.length}/{SCREENINGS.length}</div>
                      </div>
                    </div>
                  )}

                  {homeQuickTab === "upcoming" && (
                    <div style={{display:"grid",gap:10}}>
                      <div style={{background:"#F5F9FF",borderRadius:16,padding:14}}>
                        <div style={{fontSize:12,fontWeight:800,color:BEIGE.subtext,marginBottom:6}}>다음 접종</div>
                        <div style={{fontSize:15,fontWeight:900,color:BEIGE.text}}>
                          {(() => {
                            const nextVaccine = ALL_VACCINES.find((item) => !child.vaccinations.includes(item.id));
                            return nextVaccine ? nextVaccine.name + " " + nextVaccine.round : "예정된 접종이 없어요.";
                          })()}
                        </div>
                      </div>
                      <div style={{background:"#F5F9FF",borderRadius:16,padding:14}}>
                        <div style={{fontSize:12,fontWeight:800,color:BEIGE.subtext,marginBottom:6}}>다음 검진</div>
                        <div style={{fontSize:15,fontWeight:900,color:BEIGE.text}}>
                          {(() => {
                            const nextScreening = SCREENINGS.find((item) => !child.screenings.includes(item.id));
                            return nextScreening ? nextScreening.name : "예정된 검진이 없어요.";
                          })()}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
            {tab === "vaccines" && child && (
              <div>
                <div style={{fontSize:12,color:"#777",textAlign:"center",marginBottom:14}}>예방접종 시기를 확인하고 완료 여부를 바로 체크할 수 있어요.</div>
                {VACCINE_SCHEDULE.map((section) => (
                  <div key={section.period} style={{marginBottom:16}}>
                    <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
                      <span style={{fontSize:18}}>{section.icon}</span>
                      <span style={{fontSize:13,fontWeight:900,color:section.accent}}>{section.period}</span>
                    </div>
                    <div style={{display:"grid",gap:8}}>
                      {section.vaccines.map((v) => {
                        const isDone = child.vaccinations.includes(v.id);
                        return (
                          <button key={v.id} onClick={() => toggleVaccine(v.id)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,background:isDone?"#F0FFF4":"#fff",border:"1px solid " + (isDone ? "#A5D6A7" : BEIGE.line),borderRadius:16,padding:"12px 14px",cursor:"pointer",textAlign:"left"}}>
                            <div>
                              <div style={{fontSize:14,fontWeight:800,color:BEIGE.text}}>{v.name} <span style={{fontSize:12,color:"#999"}}>{v.round}</span></div>
                              <div style={{fontSize:11,color:BEIGE.subtext,marginTop:4}}>{v.desc}</div>
                            </div>
                            <div style={{fontSize:12,fontWeight:800,color:isDone?"#4CAF50":"#999"}}>{isDone ? "완료" : "체크"}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === "screening" && child && (
              <div>
                <div style={{fontSize:12,color:"#777",textAlign:"center",marginBottom:14}}>검진 시기에 맞춰 체크하면 가족과 함께 확인할 수 있어요.</div>
                {SCREENINGS.map((s) => {
                  const done = child.screenings.includes(s.id);
                  return (
                    <button key={s.id} onClick={() => toggleScreening(s.id)} style={{display:"flex",alignItems:"flex-start",gap:12,width:"100%",textAlign:"left",background:"#fff",border:"1px solid " + (done ? "#A5D6A7" : BEIGE.line),borderRadius:18,padding:16,cursor:"pointer",marginBottom:10}}>
                      <div style={{width:42,height:42,borderRadius:"50%",background:done?"#E8F5E9":"#F7F3EE",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,flexShrink:0}}>{done ? "✓" : s.icon}</div>
                      <div style={{flex:1}}>
                        <div style={{display:"flex",justifyContent:"space-between",gap:10}}>
                          <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>{s.name}</div>
                          <div style={{fontSize:11,fontWeight:800,color:done?"#4CAF50":"#999"}}>{done ? "완료" : s.range}</div>
                        </div>
                        <div style={{fontSize:12,color:BEIGE.subtext,marginTop:6,lineHeight:1.7}}>{s.items.join(", ")}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === "growth" && child && (
              <div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
                  <span style={{fontSize:15,fontWeight:900,color:BEIGE.text}}>성장 기록</span>
                  <button onClick={() => openGrowthEditor()} style={{background:"linear-gradient(135deg," + cc + "," + BEIGE.accent + ")",border:"none",borderRadius:14,padding:"9px 14px",fontSize:12,fontWeight:800,color:"#fff",cursor:"pointer"}}>키,몸무게 추가</button>
                </div>

                <div style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:16,marginBottom:12}}>
                  <div style={{fontSize:14,fontWeight:900,color:BEIGE.text,marginBottom:6}}>치과 불소도포 기록</div>
                  <div style={{fontSize:12,color:BEIGE.subtext,marginBottom:10}}>불소도포 알림은 3개월 주기로 안내돼요.</div>
                  <div style={{display:"flex",gap:10}}>
                    <input type="date" value={dentalDate} onChange={(e) => setDentalDate(e.target.value)} style={{flex:1,padding:"11px 12px",border:"1px solid " + BEIGE.line,borderRadius:12,fontSize:13,boxSizing:"border-box"}} />
                    <button onClick={handleAddDentalRecord} style={{background:"#7EA9C4",border:"none",borderRadius:12,padding:"0 14px",fontSize:12,fontWeight:800,color:"#fff",cursor:"pointer"}}>기록 추가</button>
                  </div>
                  <div style={{fontSize:12,color:BEIGE.subtext,marginTop:10}}>
                    {latestDental ? "최근 기록: " + fmt(latestDental.date) : "아직 불소도포 기록이 없어요."}
                  </div>
                </div>

                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:12}}>
                  <div style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:14}}>
                    <div style={{fontSize:12,fontWeight:800,color:BEIGE.subtext,marginBottom:6}}>최근 몸무게</div>
                    <div style={{fontSize:20,fontWeight:900,color:BEIGE.text}}>{latestWeight ? latestWeight.weight + "kg" : "-"}</div>
                    <div style={{fontSize:11,color:BEIGE.subtext,marginTop:6}}>
                      {latestWeight && avgWeight ? "평균 대비 " + weightPercentDiff + "%" : "기록을 추가하면 평균 비교가 보여요."}
                    </div>
                    <div style={{fontSize:12,fontWeight:800,color:"#7A9E9F",marginTop:8}}>{weightStatus}</div>
                  </div>
                  <div style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:14}}>
                    <div style={{fontSize:12,fontWeight:800,color:BEIGE.subtext,marginBottom:6}}>최근 키</div>
                    <div style={{fontSize:20,fontWeight:900,color:BEIGE.text}}>{latestHeight ? latestHeight.height + "cm" : "-"}</div>
                    <div style={{fontSize:11,color:BEIGE.subtext,marginTop:6}}>
                      {latestHeight && avgHeight ? "평균 대비 " + heightPercentDiff + "%" : "기록을 추가하면 평균 비교가 보여요."}
                    </div>
                    <div style={{fontSize:12,fontWeight:800,color:"#7A9E9F",marginTop:8}}>{heightStatus}</div>
                  </div>
                </div>

                <div style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:16,marginBottom:12}}>
                  <div style={{fontSize:13,fontWeight:900,color:BEIGE.text,marginBottom:10}}>성장 분석</div>
                  <div style={{display:"grid",gap:10}}>
                    <div style={{background:"#F5F9FF",borderRadius:14,padding:"12px 14px"}}>
                      <div style={{fontSize:12,fontWeight:800,color:BEIGE.subtext,marginBottom:4}}>몸무게 분석</div>
                      <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>
                        {latestWeight && avgWeight ? weightStatus : "분석 전"}
                      </div>
                      <div style={{fontSize:12,color:BEIGE.subtext,marginTop:6,lineHeight:1.7}}>
                        {latestWeight && avgWeight ? "현재 몸무게는 평균 대비 " + weightPercentDiff + "% 차이가 있어요." : "몸무게를 입력하면 평균 비교 분석을 보여줘요."}
                      </div>
                    </div>
                    <div style={{background:"#F5F9FF",borderRadius:14,padding:"12px 14px"}}>
                      <div style={{fontSize:12,fontWeight:800,color:BEIGE.subtext,marginBottom:4}}>키 분석</div>
                      <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>
                        {latestHeight && avgHeight ? heightStatus : "분석 전"}
                      </div>
                      <div style={{fontSize:12,color:BEIGE.subtext,marginTop:6,lineHeight:1.7}}>
                        {latestHeight && avgHeight ? "현재 키는 평균 대비 " + heightPercentDiff + "% 차이가 있어요." : "키를 입력하면 평균 비교 분석을 보여줘요."}
                      </div>
                    </div>
                  </div>
                </div>

                {child.growth.length === 0 ? (
                  <div style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:"30px 18px",textAlign:"center"}}>
                    <div style={{fontSize:42,marginBottom:10}}>📏</div>
                    <div style={{fontSize:15,fontWeight:900,color:BEIGE.text,marginBottom:6}}>성장 기록이 아직 없어요.</div>
                    <div style={{fontSize:12,color:BEIGE.subtext,lineHeight:1.7}}>키와 몸무게를 입력하면 성장 그래프가 자동으로 만들어져요.</div>
                  </div>
                ) : (
                  <>
                    {renderLineChart(weightRecords, "weight", "몸무게 그래프", { line:"#7EA9C4", dot:"#5B8EAF" })}

                    {renderLineChart(heightRecords, "height", "키 그래프", { line:"#9CBFDB", dot:"#7FA8C8" })}

                    {[...child.growth].reverse().map((g, i) => {
                      const originalIndex = child.growth.length - 1 - i;
                      return (
                      <button key={i} onClick={() => openGrowthEditor(g, originalIndex)} style={{display:"block",width:"100%",textAlign:"left",background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:16,padding:14,marginBottom:10,cursor:"pointer"}}>
                        <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"center"}}>
                          <div style={{fontSize:13,fontWeight:800,color:BEIGE.text}}>{fmt(g.date)}</div>
                          <div style={{fontSize:11,fontWeight:800,color:BEIGE.primaryDark,background:"#EEF5FB",borderRadius:999,padding:"5px 9px"}}>수정</div>
                        </div>
                        <div style={{fontSize:12,color:BEIGE.subtext,marginTop:6}}>
                          {g.weight ? "몸무게 " + g.weight + "kg " : ""}
                          {g.height ? "키 " + g.height + "cm" : ""}
                        </div>
                      </button>
                    );})}
                  </>
                )}
              </div>
            )}

            {tab === "care" && child && (
              <div>
                <div style={{display:"flex",flexDirection:"column",alignItems:"stretch",marginBottom:14,gap:12}}>
                  <div>
                    <div style={{fontSize:15,fontWeight:900,color:BEIGE.text,wordBreak:"keep-all"}}>증상 기록</div>
                    <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4,lineHeight:1.7,wordBreak:"keep-all",overflowWrap:"break-word"}}>증상 기록과 복약 관리를 이 탭에서 함께 볼 수 있어요.</div>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                    <button onClick={() => setTab("emergency")} style={{background:"#EEF5FB",border:"1px solid " + BEIGE.line,borderRadius:14,padding:"11px 12px",fontSize:12,fontWeight:800,color:BEIGE.primaryDark,cursor:"pointer",whiteSpace:"nowrap"}}>응급처치</button>
                    <button onClick={() => openSickModal()} style={{background:"#7EA9C4",border:"none",borderRadius:14,padding:"11px 12px",fontSize:12,fontWeight:800,color:"#fff",cursor:"pointer",whiteSpace:"nowrap"}}>기록 추가</button>
                  </div>
                </div>

                <div style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:16,marginBottom:12}}>
                  <div style={{display:"flex",flexDirection:"column",alignItems:"stretch",gap:10,marginBottom:12}}>
                    <div>
                      <div style={{fontSize:14,fontWeight:900,color:BEIGE.text,wordBreak:"keep-all"}}>복약 관리</div>
                      <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4,lineHeight:1.7,wordBreak:"keep-all",overflowWrap:"break-word"}}>오전 10시, 오후 2시처럼 시간별로 체크하고 브라우저 알림으로 확인할 수 있어요.</div>
                    </div>
                    <button onClick={() => setModal("medicine")} style={{alignSelf:"flex-end",background:"#7EA9C4",border:"none",borderRadius:12,padding:"9px 12px",fontSize:12,fontWeight:800,color:"#fff",cursor:"pointer",whiteSpace:"nowrap"}}>복약 추가</button>
                  </div>
                  {medicationSchedules.length === 0 ? (
                    <div style={{background:"#F5F9FF",borderRadius:14,padding:"18px 14px",textAlign:"center",fontSize:12,color:BEIGE.subtext}}>등록된 복약 일정이 아직 없어요.</div>
                  ) : (
                    medicationSchedules.map((medication) => {
                      const checkedTimes = getMedicationChecksForDate(medication);
                      return (
                        <div key={medication.id} style={{background:"#F9FCFF",border:"1px solid " + BEIGE.line,borderRadius:16,padding:14,marginBottom:10}}>
                          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,marginBottom:10}}>
                            <div>
                              <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>{medication.name}</div>
                              <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4}}>{medication.dose || "복용량 미기록"}</div>
                              {medication.note ? <div style={{fontSize:12,color:BEIGE.subtext,marginTop:6,lineHeight:1.6}}>{medication.note}</div> : null}
                            </div>
                            <button onClick={() => removeMedication(medication.id)} style={{background:"#EDF4FA",border:"none",borderRadius:10,padding:"6px 10px",fontSize:11,fontWeight:800,color:BEIGE.primaryDark,cursor:"pointer"}}>삭제</button>
                          </div>
                          <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
                            {(medication.times || []).map((time) => {
                              const checked = checkedTimes.includes(time);
                              return (
                                <button key={time} onClick={() => toggleMedicationCheck(medication.id, time)} style={{border:"none",borderRadius:999,padding:"8px 12px",fontSize:11,fontWeight:800,cursor:"pointer",background:checked ? "#DFF3E8" : "#EEF5FB",color:checked ? "#4E8B68" : BEIGE.primaryDark}}>
                                  {checked ? "✓ " : ""}{formatClockLabel(time)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {sickRecords.length === 0 ? (
                  <div style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:"26px 18px",textAlign:"center",color:BEIGE.subtext}}>증상 기록이 아직 없어요.</div>
                ) : (
                  sickRecords.map((record) => (
                    <button key={record.id} onClick={() => openSickModal(record)} style={{display:"block",width:"100%",textAlign:"left",background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:16,marginBottom:10,cursor:"pointer"}}>
                      <div style={{display:"flex",justifyContent:"space-between",gap:10}}>
                        <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>{record.symptoms}</div>
                        <div style={{fontSize:11,fontWeight:800,color:"#7EA9C4"}}>{fmt(record.date)}</div>
                      </div>
                      <div style={{fontSize:12,color:BEIGE.subtext,marginTop:6,lineHeight:1.7}}>{getHealthStatusText(record)}</div>
                    </button>
                  ))
                )}
              </div>
            )}

            {tab === "emergency" && child && (
              <div>
                <div style={{display:"flex",flexDirection:"column",alignItems:"stretch",marginBottom:14,gap:10}}>
                  <div>
                    <div style={{fontSize:15,fontWeight:900,color:BEIGE.text,wordBreak:"keep-all"}}>응급·정보</div>
                    <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4,lineHeight:1.7,wordBreak:"keep-all",overflowWrap:"break-word"}}>응급처치 가이드와 육아 정보를 한 화면에서 같이 볼 수 있어요.</div>
                  </div>
                  <button onClick={() => setTab("care")} style={{alignSelf:"flex-end",background:"#EEF5FB",border:"1px solid " + BEIGE.line,borderRadius:12,padding:"9px 12px",fontSize:12,fontWeight:800,color:BEIGE.primaryDark,cursor:"pointer",whiteSpace:"nowrap"}}>증상기록 보기</button>
                </div>

                <div style={{fontSize:13,fontWeight:900,color:BEIGE.primaryDark,marginBottom:4}}>응급처치 가이드</div>
                <div style={{fontSize:11,color:BEIGE.subtext,marginBottom:10,lineHeight:1.6}}>위급할 때는 119에 바로 전화하는 게 제일 빠릅니다.</div>
                {EMERGENCY_MANUALS.map((item) => {
                  const open = openEmergencyId === item.id;
                  return (
                    <button key={item.id} onClick={() => setOpenEmergencyId(open ? null : item.id)} style={{display:"block",width:"100%",textAlign:"left",background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:16,marginBottom:10,cursor:"pointer"}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12}}>
                        <div>
                          <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>{item.title}</div>
                          <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4,lineHeight:1.7,wordBreak:"keep-all",overflowWrap:"break-word"}}>{item.summary}</div>
                        </div>
                        <div style={{fontSize:16,color:BEIGE.primaryDark}}>{open ? "−" : "+"}</div>
                      </div>
                      {open ? <div style={{fontSize:12,color:BEIGE.subtext,marginTop:10,lineHeight:1.8}}>{item.body}</div> : null}
                    </button>
                  );
                })}

                <div style={{fontSize:13,fontWeight:900,color:BEIGE.primaryDark,margin:"18px 0 10px"}}>육아 정보</div>
                <div style={{display:"inline-flex",alignItems:"center",gap:8,background:"#EEF5FB",border:"1px solid " + BEIGE.line,borderRadius:999,padding:"7px 12px",fontSize:11,fontWeight:800,color:BEIGE.primaryDark,marginBottom:10}}>
                  <span>{seasonalVirusRecommendation.badge}</span>
                  <span style={{color:BEIGE.subtext,fontWeight:700}}>{seasonalVirusRecommendation.text}</span>
                </div>
                {PARENTING_CONTENT.map((item) => {
                  const open = openContentId === item.id;
                  return (
                    <button key={item.id} onClick={() => setOpenContentId(open ? null : item.id)} style={{display:"block",width:"100%",textAlign:"left",background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:16,marginBottom:10,cursor:"pointer"}}>
                      <div style={{display:"flex",justifyContent:"space-between",gap:12}}>
                        <div>
                          <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>{item.title}</div>
                          <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4}}>{item.summary}</div>
                        </div>
                        <div style={{fontSize:16,color:BEIGE.primaryDark}}>{open ? "−" : "+"}</div>
                      </div>
                      {open && <div style={{fontSize:12,color:BEIGE.subtext,marginTop:10,lineHeight:1.8}}>{item.body}</div>}
                    </button>
                  );
                })}
              </div>
            )}

            {tab === "clinic" && child && (
              <div>
                <div style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:16,marginBottom:12}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}>
                    <div>
                      <div style={{fontSize:15,fontWeight:900,color:BEIGE.text}}>내주변 소아과</div>
                      <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4}}>지도와 리뷰 흐름으로 바로 이어볼 수 있어요.</div>
                    </div>
                    <button onClick={handleNearbyPediatrics} style={{background:"#7EA9C4",border:"none",borderRadius:12,padding:"9px 12px",fontSize:12,fontWeight:800,color:"#fff",cursor:"pointer"}}>지도로 찾아보기</button>
                  </div>
                </div>
                {PEDIATRIC_GUIDE.map((clinic) => (
                  <div key={clinic.name} style={{background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:18,padding:16,marginBottom:10}}>
                    <div style={{display:"flex",justifyContent:"space-between",gap:10}}>
                      <div>
                        <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>{clinic.name}</div>
                        <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4}}>{clinic.info}</div>
                      </div>
                      <div style={{fontSize:12,fontWeight:800,color:"#E39A32"}}>{clinic.rating}</div>
                    </div>
                    <div style={{fontSize:12,color:BEIGE.subtext,marginTop:8,lineHeight:1.7}}>{clinic.summary}</div>
                  </div>
                ))}
              </div>
            )}


          </div>
        </div>
      )}
      {modal && (
        <div onClick={() => setModal(null)} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:200,display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
          <div onClick={e => e.stopPropagation()} style={{background:"#fff",borderRadius:"28px 28px 0 0",padding:28,width:"100%",maxWidth:430,maxHeight:"85vh",overflowY:"auto"}}>
            {modal === "addChild" && (<>
              <div style={{fontSize:20,fontWeight:900,color:"#333",marginBottom:6}}>{editingChildId ? "아이 정보 수정" : "아이 등록하기"}</div>
              <div style={{marginBottom:14}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>아이 이름</label>
                <input value={newChild.name} onChange={e => setNewChild(p=>({...p,name:e.target.value}))} placeholder="이름을 입력해 주세요" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
              </div>
              <div style={{marginBottom:14}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>생년월일</label>
                <input type="date" value={newChild.birthdate} onChange={e => setNewChild(p=>({...p,birthdate:e.target.value}))} autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
              </div>
              <div style={{marginBottom:18}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:8}}>성별</label>
                <div style={{display:"flex",gap:10}}>
                  {["girl","boy"].map((v) => (
                    <button key={v} onClick={() => setNewChild(p=>({...p,gender:v,avatar:getAvatarChoices(v).includes(p.avatar) ? p.avatar : getDefaultAvatar(v)}))} style={{flex:1,padding:13,border:"2px solid " + (newChild.gender===v ? "#7EA9C4" : "#F0F0F0"),borderRadius:14,background:newChild.gender===v?"#F4F8FC":"#fff",fontSize:14,fontWeight:800,color:newChild.gender===v?"#5E8AA9":"#888",cursor:"pointer"}}>{v === "girl" ? "👧 여아" : "👦 남아"}</button>
                  ))}
                </div>
              </div>
              <div style={{marginBottom:24}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:10}}>기본 캐릭터 선택</label>
                <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:12}}>
                  {getAvatarChoices(newChild.gender).map((avatarSrc, idx) => (
                    <button key={avatarSrc} onClick={() => setNewChild(p=>({...p,avatar:avatarSrc}))} style={{border:"2px solid " + (newChild.avatar===avatarSrc ? "#7EA9C4" : "#E9EEF4"),borderRadius:18,padding:12,background:newChild.avatar===avatarSrc?"#F3F8FC":"#fff",cursor:"pointer",display:"flex",alignItems:"center",gap:12,textAlign:"left",boxShadow:newChild.avatar===avatarSrc?"0 8px 18px rgba(126,169,196,0.18)":"none"}}>
                      <img src={avatarSrc} alt={`avatar-${idx + 1}`} style={{width:56,height:56,borderRadius:"50%",objectFit:"cover",border:"2px solid #F4F6F9",flexShrink:0}} />
                      <div>
                        <div style={{fontSize:14,fontWeight:800,color:"#34516D",marginBottom:4}}>{newChild.gender === "girl" ? `여아 캐릭터 ${idx + 1}` : `남아 캐릭터 ${idx + 1}`}</div>
                        <div style={{fontSize:12,color:"#7B8FA4",lineHeight:1.4}}>헤더와 아이 카드에 원형으로 보여요.</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
              <button onClick={handleAddChild} style={{width:"100%",padding:16,background:"linear-gradient(135deg,#83AFCB,#B8D3E5)",border:"none",borderRadius:16,fontSize:16,fontWeight:900,color:"#fff",cursor:"pointer"}}>{editingChildId ? "수정하기 ✓" : "등록하기 ✓"}</button>
            </>)}

            {modal === "addGrowth" && (<>
              <div style={{fontSize:20,fontWeight:900,color:"#333",marginBottom:22}}>{editingGrowthIndex !== null ? "키,몸무게 수정" : "키,몸무게 추가"}</div>
              <div style={{marginBottom:14}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>측정일</label>
                <input type="date" value={newGrowth.date} onChange={e => setNewGrowth(p=>({...p,date:e.target.value}))} style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
              </div>
              <div style={{display:"flex",gap:10,marginBottom:24}}>
                <div style={{flex:1}}>
                  <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>몸무게(kg)</label>
                  <input type="number" step="0.1" value={newGrowth.weight} onChange={e => setNewGrowth(p=>({...p,weight:e.target.value}))} placeholder="예: 8.5" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
                </div>
                <div style={{flex:1}}>
                  <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>키(cm)</label>
                  <input type="number" step="0.1" value={newGrowth.height} onChange={e => setNewGrowth(p=>({...p,height:e.target.value}))} placeholder="예: 68" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
                </div>
              </div>
              <button onClick={handleAddGrowth} style={{width:"100%",padding:16,background:"linear-gradient(135deg," + cc + "," + cc + "bb)",border:"none",borderRadius:16,fontSize:16,fontWeight:900,color:"#fff",cursor:"pointer"}}>{editingGrowthIndex !== null ? "수정하기" : "추가하기"}</button>
            </>)}

            {modal === "sick" && (<>
              <div style={{fontSize:20,fontWeight:900,color:"#333",marginBottom:22}}>증상 기록</div>
              <div style={{marginBottom:14}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>기록 날짜</label>
                <input type="date" value={newSick.date} onChange={e => setNewSick(p => ({...p, date:e.target.value}))} style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
              </div>
              <div style={{marginBottom:12}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>증상</label>
                <input value={newSick.symptoms} onChange={e => setNewSick(p => ({...p, symptoms:e.target.value}))} placeholder="예: 열, 기침, 설사" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
                <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:10}}>
                  {HEALTH_SYMPTOM_OPTIONS.map((item) => (
                    <button key={item} onClick={() => setNewSick(p => ({...p, symptoms:p.symptoms ? p.symptoms + ", " + item : item}))} style={{background:"#FFF7EE",border:"1px solid " + BEIGE.line,borderRadius:999,padding:"7px 10px",fontSize:11,fontWeight:800,color:BEIGE.primaryDark,cursor:"pointer"}}>{item}</button>
                  ))}
                </div>
              </div>
              <div style={{display:"flex",gap:10,marginBottom:12}}>
                <div style={{flex:1}}>
                  <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>체온</label>
                  <input value={newSick.temperature} onChange={e => setNewSick(p => ({...p, temperature:e.target.value}))} placeholder="예: 38.2" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
                </div>
                <div style={{flex:1}}>
                  <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>병원</label>
                  <input value={newSick.hospital} onChange={e => setNewSick(p => ({...p, hospital:e.target.value}))} placeholder="방문한 병원 이름" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
                </div>
              </div>
              <div style={{marginBottom:12}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>복용 약 메모</label>
                <input value={newSick.medicine} onChange={e => setNewSick(p => ({...p, medicine:e.target.value}))} placeholder="예: 해열제 5ml" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
              </div>
              <div style={{marginBottom:12}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:8}}>약 복용 체크</label>
                <div style={{display:"flex",gap:8}}>
                  {MEDICINE_CHECK_TABS.map((item) => (
                    <button key={String(item.key)} onClick={() => setNewSick((p) => ({...p, medicineTaken:item.key}))} style={{flex:1,background:newSick.medicineTaken === item.key ? (item.key ? "#E8F4EE" : "#FFF4E7") : "#F7F7F7",border:"1px solid " + (newSick.medicineTaken === item.key ? (item.key ? "#B7D7C4" : "#E6D2BA") : "#E5E5E5"),borderRadius:14,padding:"10px 12px",fontSize:12,fontWeight:800,color:newSick.medicineTaken === item.key ? (item.key ? "#4E8B68" : "#A26A3D") : "#888",cursor:"pointer"}}>{item.label}</button>
                  ))}
                </div>
              </div>
              <div style={{marginBottom:18}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>메모</label>
                <textarea value={newSick.note} onChange={e => setNewSick(p => ({...p, note:e.target.value}))} placeholder="병원 진료 내용, 아이 상태, 약 복용 기록 등을 적어 주세요" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",minHeight:100,padding:"14px 16px",border:"1px solid " + BEIGE.line,borderRadius:16,fontSize:15,outline:"none",boxSizing:"border-box",resize:"none",fontFamily:"'Noto Sans KR','Apple SD Gothic Neo',sans-serif"}} />
              </div>
              <div style={{display:"flex",gap:10}}>
                <button onClick={() => { setModal(null); setNewSick({date:"", symptoms:"", temperature:"", hospital:"", medicine:"", note:"", medicineTaken:false}); }} style={{flex:1,padding:15,background:"#F3EFE9",border:"none",borderRadius:16,fontSize:15,fontWeight:800,color:BEIGE.subtext,cursor:"pointer"}}>닫기</button>
                <button onClick={handleAddSickRecord} style={{flex:1,padding:15,background:"linear-gradient(135deg," + cc + "," + BEIGE.accent + ")",border:"none",borderRadius:16,fontSize:15,fontWeight:900,color:"#fff",cursor:"pointer"}}>기록 저장</button>
              </div>
            </>)}

            {modal === "medicine" && (<>
              <div style={{fontSize:20,fontWeight:900,color:"#333",marginBottom:6}}>복약 관리</div>
              <div style={{fontSize:12,color:"#888",marginBottom:18}}>복약 시간은 쉼표로 구분해 입력해 주세요. 예: 10:00, 14:00, 18:00</div>
              <div style={{marginBottom:12}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>약 이름</label>
                <input value={newMedication.name} onChange={e => setNewMedication((p) => ({ ...p, name: e.target.value }))} placeholder="예: 해열제" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
              </div>
              <div style={{marginBottom:12}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>복용량</label>
                <input value={newMedication.dose} onChange={e => setNewMedication((p) => ({ ...p, dose: e.target.value }))} placeholder="예: 5ml" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
              </div>
              <div style={{marginBottom:12}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>복약 시간</label>
                <input value={newMedication.times} onChange={e => setNewMedication((p) => ({ ...p, times: e.target.value }))} placeholder="예: 10:00, 14:00, 18:00" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
              </div>
              <div style={{marginBottom:18}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>메모</label>
                <textarea value={newMedication.note} onChange={e => setNewMedication((p) => ({ ...p, note: e.target.value }))} placeholder="식후 복용, 졸릴 수 있음 같은 메모를 남겨 보세요" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",minHeight:96,padding:"14px 16px",border:"1px solid " + BEIGE.line,borderRadius:16,fontSize:15,outline:"none",boxSizing:"border-box",resize:"none",fontFamily:"'Noto Sans KR','Apple SD Gothic Neo',sans-serif"}} />
              </div>
              <div style={{display:"flex",gap:10}}>
                <button onClick={() => { setModal(null); setNewMedication({ name: "", dose: "", times: "10:00, 14:00, 18:00", note: "" }); }} style={{flex:1,padding:15,background:"#F3EFE9",border:"none",borderRadius:16,fontSize:15,fontWeight:800,color:BEIGE.subtext,cursor:"pointer"}}>닫기</button>
                <button onClick={handleSaveMedication} style={{flex:1,padding:15,background:"linear-gradient(135deg," + cc + "," + BEIGE.accent + ")",border:"none",borderRadius:16,fontSize:15,fontWeight:900,color:"#fff",cursor:"pointer"}}>일정 저장</button>
              </div>
            </>)}

            {modal === "memo" && (<>
              <div style={{fontSize:20,fontWeight:900,color:"#333",marginBottom:6}}>메모 기록</div>
              <div style={{fontSize:12,color:"#888",marginBottom:18}}>메모를 저장하고 내용을 눌러서 다시 수정할 수 있어요.</div>
              <div style={{background:"#FFF9F2",borderRadius:18,padding:16,marginBottom:18,border:"1px solid " + BEIGE.line}}>
                <div style={{fontSize:22,fontWeight:900,color:"#4B3728",marginBottom:10}}>메모</div>
                <textarea value={memoDraft} onChange={e => setMemoDraft(e.target.value)} autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" placeholder="예: 분유 사기, 발진 크림 사기, 이유식 준비" style={{width:"100%",minHeight:110,padding:"14px 16px",border:"1px solid " + BEIGE.line,borderRadius:16,fontSize:15,outline:"none",boxSizing:"border-box",resize:"none",fontFamily:"'Noto Sans KR','Apple SD Gothic Neo',sans-serif"}} />
              </div>
              <div style={{display:"flex",gap:10}}>
                <button onClick={() => { setModal(null); setMemoDraft(""); setEditingMemoId(null); }} style={{flex:1,padding:15,background:"#F3EFE9",border:"none",borderRadius:16,fontSize:15,fontWeight:800,color:BEIGE.subtext,cursor:"pointer"}}>닫기</button>
                <button onClick={handleSaveMemo} style={{flex:1,padding:15,background:"linear-gradient(135deg," + cc + "," + BEIGE.accent + ")",border:"none",borderRadius:16,fontSize:15,fontWeight:900,color:"#fff",cursor:"pointer"}}>{editingMemoId ? "수정 저장" : "메모 저장"}</button>
              </div>
            </>)}

            {modal === "settings" && (<>
              <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:20}}>
                <img src={BABY_LOGO} alt="logo" style={{width:40,height:40,borderRadius:"50%",objectFit:"cover"}} />
                <div>
                  <div style={{fontSize:22,fontWeight:900,color:"#333"}}>설정</div>
                  <div style={{fontSize:13,color:"#999",marginTop:2}}>{appName}</div>
                </div>
              </div>
              <div style={{marginBottom:18}}>
                <label style={{fontSize:13,fontWeight:700,color:"#888",display:"block",marginBottom:6}}>앱 이름</label>
                <input value={appName} onChange={e => setAppName(e.target.value)} autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"13px 14px",border:"2px solid #F0F0F0",borderRadius:14,fontSize:15,outline:"none",boxSizing:"border-box"}} />
              </div>
              <div style={{background:"#F2F7FC",borderRadius:16,padding:16,marginBottom:14}}>
                <div style={{fontSize:13,fontWeight:800,color:"#5E8AA9",marginBottom:10}}>등록된 아이</div>
                {children.map((c,i)=>(
                  <div key={c.id} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 0",borderBottom:i<children.length-1?"1px solid #E8F1F8":"none"}}>
                    <div style={{width:40,height:40,borderRadius:"50%",overflow:"hidden",background:c.color+"22",display:"flex",alignItems:"center",justifyContent:"center",border:"1.5px solid #E7EEF5"}}>
                      <img src={getDisplayedAvatar(c)} alt={c.name} style={{width:"100%",height:"100%",objectFit:"cover"}} />
                    </div>
                    <div style={{flex:1}}>
                      <div style={{fontSize:14,fontWeight:800,color:"#333"}}>{c.name}</div>
                      <div style={{fontSize:11,color:"#aaa"}}>{ageText(c.birthdate)} · {c.gender === "girl" ? "여아" : "남아"}</div>
                    </div>
                    <div style={{display:"flex",gap:8,flexShrink:0}}>
                      <button onClick={() => openChildEditor(c)} disabled={!canEditFamily} style={{background:"#EDF4FA",border:"none",borderRadius:10,padding:"6px 12px",fontSize:12,fontWeight:700,color:"#6F8FA9",cursor:canEditFamily?"pointer":"default",opacity:canEditFamily?1:0.45}}>수정</button>
                      <button onClick={()=>{if(!canEditFamily) return; if(window.confirm(c.name+" ?뺣낫瑜???젣?좉퉴??")){applyChildrenUpdate(p=>p.filter(x=>x.id!==c.id));setSelIdx(0);}}} disabled={!canEditFamily} style={{background:"#E8F1F8",border:"none",borderRadius:10,padding:"6px 12px",fontSize:12,fontWeight:700,color:"#5E8AA9",cursor:canEditFamily?"pointer":"default",opacity:canEditFamily?1:0.45}}>삭제</button>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{background:"#F7F4FF",borderRadius:16,padding:16,marginBottom:14}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                  <div style={{fontSize:13,fontWeight:800,color:"#5D84A6"}}>가족 공유</div>
                  {user && <span style={{background:"rgba(255,255,255,0.75)",borderRadius:999,padding:"4px 8px",fontSize:10,fontWeight:900,color:"#5D84A6"}}>{formatFamilyRole(memberRole)}</span>}
                </div>
                {!hasFirebase && <div style={{fontSize:12,color:"#666",lineHeight:1.8}}>Firebase 연결 후 로그인, 초대, 가족과 기록을 실시간으로 공유할 수 있어요.</div>}
                {hasFirebase && !user && (
                  <>
                    <div style={{display:"flex",gap:8,marginBottom:10}}>
                      <button onClick={() => setAuthMode("login")} style={{flex:1,background:authMode==="login"?"#5D84A6":"#EAF3FB",border:"none",borderRadius:10,padding:"9px 10px",fontSize:12,fontWeight:800,color:authMode==="login"?"#fff":"#5D84A6",cursor:"pointer"}}>로그인</button>
                      <button onClick={() => setAuthMode("signup")} style={{flex:1,background:authMode==="signup"?"#5D84A6":"#EAF3FB",border:"none",borderRadius:10,padding:"9px 10px",fontSize:12,fontWeight:800,color:authMode==="signup"?"#fff":"#5D84A6",cursor:"pointer"}}>회원가입</button>
                    </div>
                    {authMode === "signup" && <input value={authForm.name} onChange={(e) => setAuthForm((p) => ({ ...p, name: e.target.value }))} placeholder="이름" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"11px 12px",border:"1px solid #D3E4F1",borderRadius:12,fontSize:13,boxSizing:"border-box",marginBottom:8}} />}
                    <input value={authForm.email} onChange={(e) => setAuthForm((p) => ({ ...p, email: e.target.value }))} placeholder="이메일" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"11px 12px",border:"1px solid #D3E4F1",borderRadius:12,fontSize:13,boxSizing:"border-box",marginBottom:8}} />
                    <input type="password" value={authForm.password} onChange={(e) => setAuthForm((p) => ({ ...p, password: e.target.value }))} placeholder="비밀번호" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"11px 12px",border:"1px solid #D3E4F1",borderRadius:12,fontSize:13,boxSizing:"border-box",marginBottom:8}} />
                    <button onClick={handleEmailAuth} style={{width:"100%",background:"#5D84A6",border:"none",borderRadius:12,padding:"11px 12px",fontSize:13,fontWeight:800,color:"#fff",cursor:"pointer",marginBottom:8}}>{authMode === "login" ? "이메일 로그인" : "계정 만들기"}</button>
                    <button onClick={handleGoogleLogin} style={{width:"100%",background:"#fff",border:"1px solid #D3E4F1",borderRadius:12,padding:"11px 12px",fontSize:13,fontWeight:800,color:"#5D84A6",cursor:"pointer"}}>구글 로그인</button>
                  </>
                )}
                {hasFirebase && user && (
                  <>
                    <div style={{fontSize:12,color:"#666",lineHeight:1.8,marginBottom:10}}>{familyMeta ? `현재 ${familyMeta.name}에 연결되어 있어요.` : "가족방을 만들거나 초대 코드로 참여할 수 있어요."}</div>
                    <input value={familyName} onChange={(e) => setFamilyName(e.target.value)} placeholder="가족방 이름" autoCorrect="off" autoCapitalize="off" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"11px 12px",border:"1px solid #D3E4F1",borderRadius:12,fontSize:13,boxSizing:"border-box",marginBottom:8}} />
                    <button onClick={handleCreateFamily} style={{width:"100%",background:"#5D84A6",border:"none",borderRadius:12,padding:"11px 12px",fontSize:13,fontWeight:800,color:"#fff",cursor:"pointer",marginBottom:8}}>가족방 만들기</button>
                    <input value={inviteCodeInput} onChange={(e) => setInviteCodeInput(e.target.value)} placeholder="초대 코드 입력" autoCorrect="off" autoCapitalize="characters" spellCheck={false} translate="no" lang="ko" style={{width:"100%",padding:"11px 12px",border:"1px solid #D3E4F1",borderRadius:12,fontSize:13,boxSizing:"border-box",marginBottom:8}} />
                    <button onClick={handleJoinFamily} style={{width:"100%",background:"#EAF3FB",border:"none",borderRadius:12,padding:"11px 12px",fontSize:13,fontWeight:800,color:"#5D84A6",cursor:"pointer",marginBottom:8}}>초대 코드로 참여</button>
                    {familyMeta?.inviteCodes && (
                      <div style={{display:"flex",gap:8}}>
                        <button onClick={() => handleCopyInvite("editor")} style={{flex:1,background:"#EEF5FB",border:"none",borderRadius:12,padding:"11px 12px",fontSize:12,fontWeight:800,color:"#5D84A6",cursor:"pointer"}}>편집 코드 복사</button>
                        <button onClick={() => handleCopyInvite("viewer")} style={{flex:1,background:"#F4F8FD",border:"none",borderRadius:12,padding:"11px 12px",fontSize:12,fontWeight:800,color:"#5D84A6",cursor:"pointer"}}>보기 코드 복사</button>
                      </div>
                    )}
                    <button onClick={handleLogout} style={{width:"100%",background:"#F5F5F5",border:"none",borderRadius:12,padding:"11px 12px",fontSize:13,fontWeight:800,color:"#666",cursor:"pointer",marginTop:10}}>로그아웃</button>
                  </>
                )}
                {syncMessage && <div style={{fontSize:12,color:"#5D84A6",marginTop:10,lineHeight:1.7}}>{syncMessage}</div>}
              </div>
            </>)}

            {modal === "menu" && (<>
              <div style={{fontSize:20,fontWeight:900,color:"#333",marginBottom:6}}>메뉴</div>
              <div style={{fontSize:12,color:"#888",marginBottom:18}}>알림, 로그인, 가족공유, 설정을 여기서 한 번에 관리할 수 있어요.</div>
              <div style={{display:"grid",gap:10}}>
                <button onClick={() => setModal("notification")} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:16,padding:"14px 16px",cursor:"pointer"}}>
                  <div>
                    <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>알림</div>
                    <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4}}>접종, 검진, 복약 알림을 확인해 보세요.</div>
                  </div>
                  <div style={{fontSize:12,fontWeight:900,color:"#5D84A6"}}>{notifs.length ? notifs.length + "개" : "보기"}</div>
                </button>
                <button onClick={() => setModal("settings")} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:16,padding:"14px 16px",cursor:"pointer"}}>
                  <div>
                    <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>{user ? "가족공유·로그인" : "로그인·가족공유"}</div>
                    <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4}}>{familyMeta ? familyMeta.name + " · " + formatFamilyRole(memberRole) : "가족과 베이비시터 초대, 로그인 연결을 관리해요."}</div>
                  </div>
                  <div style={{fontSize:12,fontWeight:900,color:"#5D84A6"}}>{user ? "관리" : "연결"}</div>
                </button>
                <button onClick={() => setModal("settings")} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,background:"#fff",border:"1px solid " + BEIGE.line,borderRadius:16,padding:"14px 16px",cursor:"pointer"}}>
                  <div>
                    <div style={{fontSize:14,fontWeight:900,color:BEIGE.text}}>설정</div>
                    <div style={{fontSize:12,color:BEIGE.subtext,marginTop:4}}>앱 이름과 계정, 가족방 설정을 조정할 수 있어요.</div>
                  </div>
                  <div style={{fontSize:12,fontWeight:900,color:"#5D84A6"}}>열기</div>
                </button>
              </div>
            </>)}

            {modal === "notification" && (<>
              <div style={{fontSize:20,fontWeight:900,color:"#333",marginBottom:4}}>알림</div>
              <div style={{fontSize:12,color:"#888",marginBottom:18}}>{child?.name}의 접종, 검진, 불소도포와 복약 알림을 한눈에 볼 수 있어요.</div>
              <div style={{background:"#F7F4FF",borderRadius:14,padding:"12px 14px",marginBottom:14}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}>
                  <div style={{fontSize:12,color:"#666",lineHeight:1.7}}>브라우저 알림을 켜면 중요한 일정 알림을 기기에서 바로 받을 수 있어요.</div>
                  <button onClick={handleEnableNotifications} style={{background:"#5D84A6",border:"none",borderRadius:10,padding:"8px 10px",fontSize:11,fontWeight:800,color:"#fff",cursor:"pointer"}}>{notificationPermission === "granted" ? "활성화됨" : "알림 켜기"}</button>
                </div>
              </div>
              {notifs.length === 0 ? (
                <div style={{textAlign:"center",padding:"30px 0",fontSize:14,color:"#ccc"}}>
                  <div style={{fontSize:40,marginBottom:8}}>🔔</div>
                  지금 확인할 알림이 없어요.
                </div>
              ) : (
                <div>
                  {notifs.map((note, i) => (
                    <div key={i} style={{background:"#fff",border:"1px solid #F0F0F0",borderRadius:16,padding:14,marginBottom:10}}>
                      <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"flex-start"}}>
                        <div style={{display:"flex",gap:10}}>
                          <div style={{fontSize:20}}>{note.icon}</div>
                          <div>
                            <div style={{fontSize:14,fontWeight:800,color:"#333"}}>{note.label}</div>
                            <div style={{fontSize:12,color:"#888",marginTop:4}}>{note.days < 0 ? `${Math.abs(note.days)}일 지남` : note.days === 0 ? "오늘" : `${note.days}일 남음`}</div>
                          </div>
                        </div>
                        <div style={{fontSize:11,fontWeight:800,color:note.color || "#999"}}>{note.type}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>)}

            {modal === "premium" && (<>
              <div style={{fontSize:20,fontWeight:900,color:"#333",marginBottom:6}}>프리미엄 PDF 저장</div>
              <div style={{fontSize:12,color:"#888",marginBottom:18}}>PDF 저장 기능은 프리미엄 기능으로 안내되고 있어요.</div>
              <div style={{background:"linear-gradient(135deg,#FFF8E8,#F5E7B7)",borderRadius:18,padding:16,marginBottom:16}}>
                <div style={{fontSize:14,fontWeight:900,color:"#8F6A12",marginBottom:8}}>PDF 저장에 포함되는 내용</div>
                <div style={{fontSize:12,color:"#6F5A1F",lineHeight:1.9}}>예방접종 기록과 검진 일정<br />성장기록과 메모 요약<br />가족과 공유하기 좋은 인쇄용 정리본</div>
              </div>
              <div style={{display:"flex",gap:10}}>
                <button onClick={() => setModal(null)} style={{flex:1,padding:14,background:"#F3EFE9",border:"none",borderRadius:14,fontSize:14,fontWeight:800,color:"#888",cursor:"pointer"}}>닫기</button>
                <button onClick={() => { setIsPremium(true); setModal(null); window.print(); }} style={{flex:1,padding:14,background:"#8F6A12",border:"none",borderRadius:14,fontSize:14,fontWeight:900,color:"#fff",cursor:"pointer"}}>PDF 저장하기</button>
              </div>
            </>)}
          </div>
        </div>
      )}


    </div>
  );
}









// 12지신 수호신 데이터 & 상점 & 결제 게이트웨이 구조
window.GUARDIANS = [
  {
    id: 'rat', zodiac: '자(子)', name: '서신 흑묘', role: '암살자',
    hp: 3400, speed: 245, damage: 640, range: 360, reload: 1.05,
    projCount: 2, spread: 0.14, projSpeed: 640, projType: 'proj_star',
    ultName: '그림자 분신 연격', ultType: 'burst',
    primary: '#334155', accent: '#38bdf8', priceGold: 0, unlockedDefault: true
  },
  {
    id: 'ox', zodiac: '축(丑)', name: '우신 태산', role: '탱커',
    hp: 5600, speed: 198, damage: 780, range: 260, reload: 1.45,
    projCount: 3, spread: 0.32, projSpeed: 510, projType: 'proj_slash',
    ultName: '태산 진격 돌진', ultType: 'dash',
    primary: '#7c2d12', accent: '#f59e0b', priceGold: 0, unlockedDefault: true
  },
  {
    id: 'tiger', zodiac: '인(寅)', name: '백호 산군', role: '전사',
    hp: 4300, speed: 228, damage: 740, range: 340, reload: 1.25,
    projCount: 3, spread: 0.24, projSpeed: 580, projType: 'proj_slash',
    ultName: '백호 포효 돌진', ultType: 'dash',
    primary: '#f8fafc', accent: '#38bdf8', priceGold: 0, unlockedDefault: true
  },
  {
    id: 'rabbit', zodiac: '묘(卯)', name: '옥토 월령', role: '저격수',
    hp: 3200, speed: 235, damage: 1120, range: 520, reload: 1.5,
    projCount: 1, spread: 0, projSpeed: 760, projType: 'proj_jade',
    ultName: '월광 5연발 세례', ultType: 'nova',
    primary: '#f1f5f9', accent: '#f472b6', priceGold: 0, unlockedDefault: true
  },
  {
    id: 'dragon', zodiac: '진(辰)', name: '청룡 뇌제', role: '마법사',
    hp: 3900, speed: 220, damage: 960, range: 460, reload: 1.4,
    projCount: 1, spread: 0, projSpeed: 660, projType: 'proj_bolt',
    ultName: '천둥 용뇌 폭풍', ultType: 'nova',
    primary: '#0284c7', accent: '#38e5c5', priceGold: 800, unlockedDefault: false
  },
  {
    id: 'snake', zodiac: '사(巳)', name: '현사 독화', role: '제어형',
    hp: 3600, speed: 226, damage: 560, range: 430, reload: 1.15,
    projCount: 2, spread: 0.16, projSpeed: 600, projType: 'proj_jade',
    ultName: '맹독 회오리 탄막', ultType: 'nova',
    primary: '#166534', accent: '#a3e635', priceGold: 900, unlockedDefault: false
  },
  {
    id: 'horse', zodiac: '오(午)', name: '적토 염마', role: '기동전사',
    hp: 4000, speed: 252, damage: 720, range: 350, reload: 1.18,
    projCount: 2, spread: 0.18, projSpeed: 650, projType: 'proj_fire',
    ultName: '적토 화염 질주', ultType: 'dash',
    primary: '#b91c1c', accent: '#fb923c', priceGold: 1000, unlockedDefault: false
  },
  {
    id: 'goat', zodiac: '미(未)', name: '선양 운령', role: '서포터',
    hp: 4100, speed: 218, damage: 680, range: 420, reload: 1.25,
    projCount: 1, spread: 0, projSpeed: 590, projType: 'proj_wind',
    ultName: '선계 치유의 성역', ultType: 'heal',
    primary: '#fef3c7', accent: '#34d399', priceGold: 1100, unlockedDefault: false
  },
  {
    id: 'monkey', zodiac: '신(申)', name: '제천 대성', role: '근접전사',
    hp: 4400, speed: 240, damage: 820, range: 310, reload: 1.15,
    projCount: 3, spread: 0.28, projSpeed: 610, projType: 'proj_fire',
    ultName: '여의봉 난무 회전', ultType: 'nova',
    primary: '#d97706', accent: '#fef08a', priceGold: 1300, unlockedDefault: false
  },
  {
    id: 'rooster', zodiac: '유(酉)', name: '봉황 주작', role: '포격수',
    hp: 3500, speed: 225, damage: 940, range: 490, reload: 1.38,
    projCount: 2, spread: 0.12, projSpeed: 690, projType: 'proj_fire',
    ultName: '주작 홍염 날개', ultType: 'burst',
    primary: '#dc2626', accent: '#facc15', priceGold: 1500, unlockedDefault: false
  },
  {
    id: 'dog', zodiac: '술(戌)', name: '천구 수문', role: '돌격수',
    hp: 4600, speed: 230, damage: 760, range: 350, reload: 1.2,
    projCount: 2, spread: 0.2, projSpeed: 620, projType: 'proj_bolt',
    ultName: '천구 월식 돌격', ultType: 'dash',
    primary: '#475569', accent: '#c084fc', priceGold: 1700, unlockedDefault: false
  },
  {
    id: 'pig', zodiac: '해(亥)', name: '금돈 복신', role: '중장갑',
    hp: 5800, speed: 202, damage: 700, range: 290, reload: 1.35,
    projCount: 4, spread: 0.4, projSpeed: 520, projType: 'proj_star',
    ultName: '황금 복주머니 치유', ultType: 'heal',
    primary: '#be185d', accent: '#fbbf24', priceGold: 2000, unlockedDefault: false
  }
];

window.SHOP_JADE_PACKS = [
  { id: 'jade_100', name: '소형 영옥 주머니', jades: 100, priceKrw: 1200, badge: '입문' },
  { id: 'jade_350', name: '중형 영옥 함', jades: 350, priceKrw: 3900, badge: '인기' },
  { id: 'jade_800', name: '천상 영옥 보물함', jades: 800, priceKrw: 7900, badge: '+15% 보너스' },
  { id: 'jade_2000', name: '황제의 옥새 궤', jades: 2000, priceKrw: 16900, badge: '최고 효율' }
];

// 유료 결제 게이트웨이 추상화 계층
// 실제 서비스 시 토스페이먼츠 / 포트원(PortOne) / Stripe SDK를 이 객체에 연결하면 즉시 실결제로 전환됩니다.
window.PaymentGateway = {
  provider: 'TEST_SANDBOX', // 'TOSS_PAYMENTS' | 'PORTONE' | 'STRIPE' | 'TEST_SANDBOX'
  async requestPayment({ itemId, itemName, amountKrw, buyerName }) {
    if (this.provider === 'TEST_SANDBOX') {
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve({
            success: true,
            orderId: 'ZB-' + Date.now(),
            itemId,
            amountKrw,
            buyerName
          });
        }, 450);
      });
    }
    throw new Error('실결제 프로바이더 SDK 키를 설정해 주세요.');
  }
};

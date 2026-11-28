import type { Dict } from '../../dict'
import type en from '../en/layout'

// The layout namespace, Traditional Chinese.
const layout: Dict<typeof en> = {
  nav: {
    views: '頁面',
    overviewHome: 'fru-lab 總覽',
    lab: '實驗室',
    tools: '工具',
    overview: '總覽',
    events: '事件',
    logs: '日誌',
    coreNetwork: '核網',
    ran: 'free-ran (gNB)',
    ue: 'free-ue (UE)',
    images: '映像',
    addresses: '位址',
    guide: '使用指南',
    lightTheme: '淺色主題',
    darkTheme: '深色主題',
    logOut: '登出',
    language: '語言',
  },
  crumb: {
    breadcrumb: '導覽路徑',
    coreNetwork: '核網',
    overview: '總覽',
    tools: '工具',
  },
  bar: {
    labStatus: '實驗室狀態',
    core: '核網',
    gnb: 'gnb',
    ue: 'ue',
    off: '關',
    external: '外部',
    apiUp: 'api',
    apiDown: 'api 斷線',
    apiConnected: 'API 已連線',
    apiNotAnswering: 'API 沒有回應',
  },
  login: {
    bannerAlt: 'fru-lab：free5GC 與 free-ran-ue 跑在容器裡，以 5G 相連',
    feature1Title: '部署 5G 實驗室',
    feature1Text: '一鍵在 Docker 上跑起 free5GC、gNB 和 UE。',
    feature2Title: '管理用戶',
    feature2Text: '透過 free5GC webconsole 新增、編輯和批次建立 UE 用戶。',
    feature3Title: '即時觀察',
    feature3Text: '即時狀態、容器日誌，每個 UE 都能開終端機。',
    title: '登入',
    subtitle: '使用 fru-lab config.yaml 裡的帳號。',
    username: '帳號',
    password: '密碼',
    signIn: '登入',
    signingIn: '登入中…',
    success: '登入成功',
    failed: '登入失敗',
  },
}

export default layout

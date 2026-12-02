import styles from '../guide.module.css'
import { B, Careful, Shot, Steps, Tip, Where, type GuideContent } from '../parts'
import imgAddresses from '../img/zh-TW/addresses.webp'
import imgCoreExternalForm from '../img/zh-TW/core-external-form.webp'
import imgCoreGroup from '../img/zh-TW/core-group.webp'
import imgGnbExternalForm from '../img/zh-TW/gnb-external-form.webp'
import imgLanguage from '../img/zh-TW/language.webp'
import imgCores from '../img/zh-TW/cores.webp'
import imgEvents from '../img/zh-TW/events.webp'
import imgEventsHandover from '../img/zh-TW/events-handover.webp'
import imgFree5gc from '../img/zh-TW/free5gc.webp'
import imgGnbConfig from '../img/zh-TW/gnb-config.webp'
import imgGnbNew from '../img/zh-TW/gnb-new.webp'
import imgGnbs from '../img/zh-TW/gnbs.webp'
import imgImages from '../img/zh-TW/images.webp'
import imgOverview from '../img/zh-TW/overview.webp'
import imgSubscriberNew from '../img/zh-TW/subscriber-new.webp'
import imgSubscribers from '../img/zh-TW/subscribers.webp'
import imgTeardown from '../img/zh-TW/teardown.webp'
import imgTerminal from '../img/zh-TW/terminal.webp'
import imgTerminalSplit from '../img/zh-TW/terminal-split.webp'
import imgTwin from '../img/zh-TW/twin.webp'
import imgTwinAfter from '../img/zh-TW/twin-after.webp'
import imgTwinHandingOver from '../img/zh-TW/twin-handing-over.webp'
import imgTwinMeasuring from '../img/zh-TW/twin-measuring.webp'
import imgTwinSettings from '../img/zh-TW/twin-settings.webp'
import imgUeDeployMenu from '../img/zh-TW/ue-deploy-menu.webp'
import imgUeNew from '../img/zh-TW/ue-new.webp'

// The guide in Traditional Chinese (Taiwan), the same chapters and ids as
// en.tsx. Button chips (<B>) and page names quote the zh-TW UI labels
// exactly. The screenshots still show the English UI, so the first time a
// chapter names a button, tab or page, its English label follows in
// parentheses to match the picture. Log lines and messages from the
// backend stay in English, as the app shows them.

const zhTW: GuideContent = {
  crumb: '使用指南',
  tocTitle: '使用指南',
  tocAria: '使用指南章節',
  title: 'fru-lab 使用指南',
  intro: <>從零開始，需要的都在這裡。第一次來嗎？先讀<b>fru-lab 是什麼？</b>，再照著<b>第一個實驗室，一步一步來</b>做，大約十分鐘就好。</>,
  labels: { tip: '小提示', careful: '注意', openFullSize: '開啟原尺寸圖片' },
  chapters: [
    {
      id: 'what',
      title: 'fru-lab 是什麼？',
      body: (
        <>
          <p>fru-lab 讓你在這台電腦上，直接從瀏覽器架起一個小型的模擬 5G 行動網路，完全不用自己寫設定檔。</p>
          <p>真正的行動網路有三大部分。fru-lab 三個都幫你準備好了，每一個都是一個 Docker 容器：</p>
          <div className={styles.chain} aria-label="UE 連到 gNB，再連到核網，最後到網際網路">
            <span><b>UE</b><i>手機</i></span>
            <em>無線電 (Uu)</em>
            <span><b>gNB</b><i>基地台</i></span>
            <em>N2 · N3</em>
            <span><b>核網</b><i>電信業者的大腦</i></span>
            <em>N6</em>
            <span><b>DN</b><i>網際網路</i></span>
          </div>
          <ul>
            <li><b>核網</b>用的是 <b>free5GC</b>。它決定誰可以使用網路、發給手機 IP 位址，並把手機的流量送出去。</li>
            <li><b>gNB</b>（基地台）和 <b>UE</b>（手機）用的是 <b>free-ran-ue</b>。</li>
            <li>全部跑起來之後，UE 會拿到一個 IP 位址，你可以在它裡面開一個終端機，透過你的模擬網路 <code>ping</code> 網際網路。</li>
          </ul>
          <p>所有事情都用滑鼠點一點就好。fru-lab 會幫你寫設定、選 IP 位址、啟動容器。一個執行中的實驗室長這樣：</p>
          <Shot src={imgOverview} alt="總覽頁面上一個執行中的實驗室：四個 UE、四個 gNB、兩個核網和網際網路" marks={[
            <>選單。<b>實驗室</b>放的是你要建立的東西；<b>工具</b>放的是輔助功能，包括這份指南。</>,
            <><b>拓樸</b>/ <b>數位分身</b>：用圖表或地圖來看實驗室。</>,
            <><B>全部拆除</B>：停止所有東西。</>,
            <><b>事件</b>：剛剛發生了什麼，用白話說明。</>,
          ]}>左邊是手機，中間是基地台，接著是核網，最右邊是網際網路。綠色代表執行中。</Shot>
        </>
      ),
    },
    {
      id: 'words',
      title: '你會看到的名詞',
      body: (
        <>
          <p>這些不用背。看到不懂的詞，再回來這裡查就好。</p>
          <dl className={styles.glossary}>
            <dt>核網（Core / core network）</dt><dd>電信業者的中央系統（free5GC）。沒有執行中的核網，其他東西都不會動。</dd>
            <dt>AMF</dt><dd>核網裡負責讓手機加入網路（註冊）的部分。gNB 透過 <b>N2</b> 和它溝通。</dd>
            <dt>UPF</dt><dd>核網裡負責傳送手機資料的部分。gNB 透過 <b>N3</b> 把資料送給它。</dd>
            <dt>gNB</dt><dd>5G 基地台。</dd>
            <dt>UE</dt><dd>「User Equipment」（用戶設備），也就是手機。</dd>
            <dt>用戶（Subscriber）</dt><dd>核網認得的一張 SIM 卡。核網裡要有 IMSI 和金鑰都相同的用戶，UE 才能加入。</dd>
            <dt>IMSI</dt><dd>手機的身分號碼，例如 <code>imsi-208930000000001</code>：國家碼（208）、網路碼（93），其餘是 MSIN。</dd>
            <dt>Profile</dt><dd>一個 gNB 或一個 UE 的儲存設定，就像一份食譜。一個 profile = 一個 gNB 或一個 UE。要先儲存 profile 才能啟動它。</dd>
            <dt>部署 / 停止（Deploy / Stop）</dt><dd>啟動 / 停止容器。</dd>
            <dt>Uu、N2、N3、N6</dt><dd>連線的名稱：Uu 是手機和基地台之間的無線電，N2 和 N3 從基地台連到核網，N6 從核網連到網際網路。</dd>
            <dt>DN</dt><dd>「Data Network」（資料網路）：手機流量要去的地方，通常叫做 <code>internet</code>。</dd>
            <dt>切片（Slice，SST / SD）</dt><dd>網路裡的一個虛擬網路。UE 和它的 gNB 必須在同一個切片上。</dd>
            <dt>RSRP</dt><dd>訊號有多強，單位是 dBm。一定是負數：−80 很好，−100 偏弱，−124 就是沒有訊號。</dd>
            <dt>換手（Handover）</dt><dd>把手機從一個基地台移到另一個基地台，而且不斷線，就像你開車沿著路走的時候一樣。</dd>
            <dt>網卡（網路介面）</dt><dd>這台電腦的網路卡，例如 <code>ens18</code> 或 <code>eth0</code>：就是網路線（或虛擬的網路線）插進去的地方。</dd>
            <dt>遮罩（prefix length）</dt><dd>位址後面的 <code>/24</code>，代表它所在的網路有多大。<code>192.168.20.10/24</code> 的意思是「192.168.20.0 – 192.168.20.255 這個網路裡的 .10」。照那個網路上其他機器用的填就對了。</dd>
          </dl>
        </>
      ),
    },
    {
      id: 'before',
      title: '開始之前',
      body: (
        <>
          <h3>啟動 fru-lab</h3>
          <p>這台電腦上要先有在執行的 Docker。接著用下面兩種方式之一啟動 fru-lab（擇一，千萬不要兩個都開）：</p>
          <ul>
            <li><b>從原始碼跑</b>：在 fru-lab 資料夾執行一次 <code>make</code> 編譯，然後 <code>make run</code>。按 Ctrl+C 停止。</li>
            <li><b>用容器跑</b>：在 <code>docker</code> 資料夾執行 <code>docker compose up -d</code>。用 <code>docker compose down</code> 停止。</li>
          </ul>
          <p>用瀏覽器打開 <code>http://&lt;這台電腦的位址&gt;:8888</code>，用 fru-lab 的 <code>config.yaml</code> 裡的帳號登入（沒改過的話是 <code>admin</code> / <code>frulab</code>）。</p>
          <h3>選擇語言</h3>
          <p>選單最下方的按鈕可以切換 English 和中文（登入頁右上角也有）。fru-lab 會記住你的選擇。</p>
          <Shot src={imgLanguage} alt="選單最下方的語言按鈕" marks={[<>按下去，整個介面就會切換成另一種語言。</>]} />
          <h3>檢查映像</h3>
          <Steps>
            <li>如果右上角的狀態顯示 API 斷線，代表 fru-lab 本身沒有在執行。</li>
            <li>打開 <Where path={['工具', '映像']} to="/images" />。每個映像都應該顯示<b>已拉取</b>。如果有缺少的，按上方的<B>拉取缺少的映像</B>然後等待。第一次拉取可能要幾分鐘。
              <Shot src={imgImages} alt="映像頁面，列出 fru-lab 用到的每個 Docker 映像" marks={[
                <><B>拉取缺少的映像</B>會下載所有這台電腦上還沒有的映像。</>,
                <><B>更新</B>下載單一映像的最新版本（<B>清除</B>則是把它移除）。</>,
                <><b>已拉取</b>：映像已經在這裡，隨時可以用。</>,
              ]} />
            </li>
            <li>就這樣，你已經準備好了。</li>
          </Steps>
          <Careful>千萬不要在同一台電腦上啟動第二份 fru-lab（例如容器在跑的時候又執行 <code>make run</code>）。任何一份停止時，都會停掉這台機器上<b>所有</b>實驗室容器，包括另一份啟動的那些。就算第二份因為 8888 埠已被佔用而啟動失敗，它退出時也會這樣做。</Careful>
        </>
      ),
    },
    {
      id: 'first-lab',
      title: '第一個實驗室，一步一步來',
      body: (
        <>
          <p>請照這個順序做完這五個步驟。順序很重要：手機需要基地台，基地台需要核網。</p>
          <h3>1. 啟動核網</h3>
          <Steps>
            <li>打開 <Where path={['核網', 'free5GC']} to="/core-network/lab" />。</li>
            <li>按右邊的<B>部署 Basic</B>。（執行之後，同一個按鈕會變成<B>停止核網</B>。）</li>
            <li>等到每個網路功能（AMF、SMF、UPF…）都顯示 RUNNING。大約需要半分鐘。</li>
          </Steps>
          <Shot src={imgFree5gc} alt="free5GC 頁面，十二個網路功能全部執行中" marks={[
            <><b>用戶</b>分頁，第 2 步會用到。</>,
            <>部署按鈕：停止時是<B>部署 Basic</B>，執行時是<B>停止核網</B>。還有 gNB 在使用這個核網時，它會變成灰色（上方會有黃色說明）。</>,
            <>核網的每個網路功能。全部都應該是 RUNNING。</>,
          ]} />
          <h3>2. 新增用戶（SIM 卡）</h3>
          <Steps>
            <li>在同一個 free5GC 頁面，打開上方的<b>用戶</b>分頁。</li>
            <li>按<B>新增用戶</B>。表單已經填好 free5GC 的測試 SIM（<code>imsi-208930000000001</code>），什麼都不用改。</li>
            <li>按表單底部的<B>建立</B>。</li>
          </Steps>
          <Shot src={imgSubscribers} alt="用戶分頁，上面有新增用戶和批次新增按鈕" marks={[
            <><B>新增用戶</B>：一張 SIM。</>,
            <><B>批次新增</B>：一次新增多張 IMSI 依序遞增的 SIM。</>,
          ]} />
          <Shot src={imgSubscriberNew} alt="新增用戶表單，已經填好 free5GC 的測試 SIM">表單一開始就是 free5GC 的測試 SIM。UE profile 的預設值和它一致，所以直接按<B>建立</B>就好。</Shot>
          <h3>3. 建立並啟動 gNB（基地台）</h3>
          <Steps>
            <li>打開 <Where path={['free-ran (gNB)']} to="/free-ran" />。</li>
            <li>按<B>+ 新增</B>。每個欄位都保持原樣，它已經指向你剛啟動的 free5GC。想要的話可以取個名字。</li>
            <li>如果某個欄位變成紅色，代表另一個 profile 已經用了這個值：按它下方的<B>使用 …</B>按鈕，套用建議的可用值。</li>
            <li>按<B>儲存 profile</B>，再按這一列最後面的<B>部署 ▾</B>，選擇核網。</li>
            <li>等到出現綠色圓點。在總覽頁面上，你會看到一條從 gNB 連到核網、標著 <b>N2 · N3</b> 的線。</li>
          </Steps>
          <Shot src={imgGnbNew} alt="新的 gNB profile 表單，gNB ID 已被占用，下方有建議的可用值" marks={[
            <><B>取消</B>會丟掉這個新的 profile。</>,
            <>已被占用的值（這裡是 gNB ID）會變紅；<B>使用 000318</B>會填入一個可用的值。</>,
            <>沒有紅色欄位時，就可以按<B>儲存 profile</B>。</>,
          ]} />
          <h3>4. 建立並啟動 UE（手機）</h3>
          <Steps>
            <li>打開 <Where path={['free-ue (UE)']} to="/free-ue" />。</li>
            <li>按<B>+ 新增</B>。預設值和你在第 2 步新增的用戶一致，保持原樣即可。</li>
            <li>按<B>儲存 profile</B>，再按<B>部署 ▾</B>，選擇第 3 步的 gNB。</li>
          </Steps>
          <Shot src={imgUeNew} alt="新的 UE profile 表單" marks={[<><B>取消</B></>, <>已被占用的 IMSI，以及可以改用的可用值。</>, <><B>儲存 profile</B></>]} />
          <Shot src={imgUeDeployMenu} alt="已停止 UE 的部署選單，列出它可以連接的 gNB" marks={[
            <>已停止 UE 的<B>部署 ▾</B>（在它那一列，或在詳細資料的上方）。</>,
            <>要連到哪裡：profile 裡儲存的 gNB、<b>自動</b>（同一切片上任何執行中的 gNB），或指定某一個 gNB。</>,
          ]} />
          <h3>5. 確認可以用</h3>
          <Steps>
            <li>打開 <Where path={['總覽']} to="/" />。UE 應該會變綠色，並顯示一個 IP 位址，例如 <code>10.60.0.1</code>。</li>
            <li>對 UE 按兩下，下方會開啟一個終端機。</li>
            <li>輸入 <code>ping -c 3 -I ueTun0 8.8.8.8</code> 然後按 Enter。如果看到回應，你的模擬手機就已經透過你的模擬網路連上網際網路了。</li>
            <li>輸入 <code>exit</code> 關閉終端機。</li>
          </Steps>
          <Shot src={imgTerminal} alt="拓樸下方的 UE 終端機，正在透過實驗室 ping" marks={[<>UE 的終端機。<code>ueTun0</code> 是它的行動網路連線；回應經過 gNB、核網，一路從網際網路回來。</>]} />
          <Tip>卡住了嗎？看看 <Where path={['總覽', '事件']} to="/events" />。它會用白話一步一步告訴你發生了什麼，以及哪裡失敗了。</Tip>
        </>
      ),
    },
    {
      id: 'pages',
      title: '各個頁面介紹',
      body: (
        <>
          <h3>總覽</h3>
          <ul>
            <li><b>拓樸</b>：所有執行中東西的圖表。每個核網是一列：UE → gNB → 核網 → 資料網路。點一下節點，右邊會顯示它的詳細資料；對執行中的 gNB 或 UE 按兩下，會開啟終端機。</li>
            <li><b>數位分身</b>：把同一個實驗室畫成地圖上的點，讓你擺放基地台和手機、看訊號。請看下方的<i>地圖（數位分身）</i>。</li>
            <li><b>事件</b>：所有發生過的事，寫成看得懂的句子。可以搜尋、依警告 / 錯誤篩選、依任何欄位排序。
              <Shot src={imgEvents} alt="事件頁面：一張可搜尋的表格，列出所有發生過的事" />
            </li>
            <li><b>日誌</b>：每個容器的原始輸出，事件不夠用的時候再來看。</li>
            <li><B>全部拆除</B>（在右上角，只有在有東西執行時才會出現）：依照正確順序停止所有東西。你的 profile 都會保留。</li>
          </ul>
          <h3>核網</h3>
          <ul>
            <li>核網的列表。<b>free5GC</b> 是 fru-lab 幫你執行的實驗室核網。</li>
            <li>你可以再加更多：這台電腦上的第二個 free5GC，或是你網路上其他地方的<b>外部核網</b>。請看<i>不只一個核網</i>。</li>
            <li>每個 free5GC 都有自己的<b>用戶</b>分頁。</li>
          </ul>
          <h3>free-ran (gNB) 和 free-ue (UE)</h3>
          <ul>
            <li>左邊：profile 列表。右邊：選取的那一個，有<b>狀態</b>分頁（是否在執行、它的位址）和<b>設定</b>分頁（編輯它，並看到它實際會用的設定檔）。</li>
            <li>列表上方：<B>+ 新增</B>、<B>批次建立</B>、搜尋，以及只顯示執行中項目的篩選。</li>
            <li>勾選多列，可以一次部署或刪除很多個。<B>啟動全部已停止</B>/ <B>全部停止</B>就是字面上的意思。</li>
            <li>每一列最後面都有自己的<B>部署 ▾</B>/ <B>停止</B>。</li>
            <li>點欄位標題可以依該欄排序。</li>
          </ul>
          <Shot src={imgGnbs} alt="gNB 頁面：左邊是 gNB profile 列表，右邊是選取的那一個" marks={[
            <><B>+ 新增</B> profile。旁邊的數字是<B>批次建立</B>一次會建立幾個。</>,
            <><B>批次建立</B>：從選取的 profile 建立很多個 profile。</>,
            <>這一列自己的<B>停止</B>（已停止時則是<B>部署 ▾</B>）。</>,
            <><B>複製</B>：複製一份出來修改。</>,
            <><b>設定</b>分頁：編輯 profile，並看到它實際的設定檔。</>,
            <>黃色說明會告訴你某件事為什麼現在不能做：這裡是因為還有 UE 在使用，所以 gNB 不能停止。</>,
          ]} />
          <h3>工具</h3>
          <ul>
            <li><b>映像</b>：fru-lab 用到的 Docker 映像。可以下載（<B>拉取缺少的映像</B>、<B>更新</B>）或移除（<B>清除</B>）。</li>
            <li><b>位址</b>：fru-lab 發出的每個 IP 位址，以及發給了誰。你永遠不需要自己輸入實驗室的 IP；這個頁面只是讓你查看。
              <Shot src={imgAddresses} alt="位址頁面：每個位址池，以及誰持有哪個位址" />
            </li>
            <li><b>使用指南</b>：就是這一頁。</li>
          </ul>
        </>
      ),
    },
    {
      id: 'profiles',
      title: 'Profile：每個 gNB 或 UE 一份食譜',
      body: (
        <>
          <ul>
            <li>一個 <b>gNB profile</b> 就是剛好一個 gNB。一個 <b>UE profile</b> 就是剛好一個 UE。十支手機 = 十個 UE profile。</li>
            <li>沒有儲存的 profile，什麼都不能部署。</li>
            <li><B>複製</B>（在右邊的詳細資料裡）會複製一個 profile，讓你改幾個欄位。必須唯一的欄位（名稱、gNB ID、IMSI…）會被檢查：如果你選了已被占用的值，fru-lab 會告訴你，並建議下一個可用的值。按下建議值就會套用。</li>
            <li><B>批次建立</B>會從一個 profile 一次建立很多個。UE 的 IMSI 會依序遞增（…001、…002、…）；gNB 則是 gNB ID 依序遞增。</li>
            <li>每個 gNB profile 都記得它要連到哪個核網；每個 UE profile 都記得它要連到哪個 gNB。批次的<B>部署所選</B>會用這些設定。每一列自己的<B>部署 ▾</B>則每次都會問你。</li>
          </ul>
          <Careful>批次建立的 UE 也需要用戶。在用戶頁面按<B>批次新增</B>，建立 IMSI 相同的用戶（它們也會用同樣的方式遞增）。</Careful>
        </>
      ),
    },
    {
      id: 'more',
      title: '更多 gNB、更多 UE',
      body: (
        <>
          <Steps>
            <li>建立第二個 gNB profile：選取第一個，按<B>複製</B>，接受建議的 gNB ID，儲存。</li>
            <li>部署它。fru-lab 會自動給它自己的位址。</li>
            <li>部署 UE 時，選擇它要用哪個 gNB。或者就留在自動。</li>
          </Steps>
          <p>現在你會在總覽上看到兩個基地台，各自有自己的手機。</p>
          <Tip>gNB 上還有 UE 在執行時，gNB 不能停止；核網上還有 gNB 在執行時，核網也不能停止。按鈕會變成灰色，並告訴你原因。請從手機那一端開始停，或直接用<B>全部拆除</B>。</Tip>
        </>
      ),
    },
    {
      id: 'cores',
      title: '不只一個核網',
      body: (
        <>
          <p>打開 <Where path={['核網']} to="/core-network" />，按<B>+ 新增核網</B>。有兩種類型。</p>
          <Shot src={imgCores} alt="核網列表和它的「+ 新增核網」按鈕" marks={[<><B>+ 新增核網</B>：新增一個核網。</>, <>每個核網的 <b>5GC 群組</b>。群組相同的核網是同一套 5G 核網的不同 AMF。</>]} />
          <h3>這台電腦上的第二個 free5GC</h3>
          <p>類型選<b>本機上的 free5GC</b>，取個名字。fru-lab 會幫它選好所有位址。按它那一列的<B>部署 ▾</B>來啟動。它有自己的用戶，它的 gNB 也在它自己的網路上。</p>
          <h3>在別的地方的核網（外部核網）</h3>
          <p>給跑在另一台機器上的 5G 核網用。gNB 還是在這台電腦上，透過這台電腦的某張網卡連過去。</p>
          <Steps>
            <li>類型選<b>外部核網</b>，取個名字。</li>
            <li>填核網的 <b>N2 IP</b>（它的 AMF），並選 <b>N2 介面</b>：這台電腦上能連到那個位址的網卡。</li>
            <li>用同樣方式填 <b>N3 IP</b>（它的 UPF）並選 <b>N3 介面</b>，通常和 N2 是同一張網卡。</li>
            <li><b>5GC 群組</b>保持<i>無</i>，除非這個核網是你已加入的某套 5G 核網的另一個 AMF（見「換手」中的<i>在兩個 AMF 之間換手</i>）。</li>
            <li>按<B>新增核網</B>，再按它那一列的<B>啟用</B>。</li>
          </Steps>
          <Shot src={imgCoreExternalForm} alt="新增外部核網的表單" marks={[
            <>類型：<b>外部核網</b>。</>,
            <>核網 AMF 的位址（N2）。</>,
            <>能連到 AMF 的網卡，清單裡是這台電腦的網卡。</>,
            <>核網 UPF 的位址（N3）。</>,
            <>能連到 UPF 的網卡。</>,
            <><b>5GC 群組</b>。自成一套核網就保持<i>無</i>。</>,
            <><B>新增核網</B>：儲存。</>,
          ]} />
          <h3>接到外部核網的 gNB</h3>
          <Steps>
            <li>在 <Where path={['free-ran (gNB)']} to="/free-ran" /> 按<B>+ 新增</B>，核網選這個外部核網。它的 N2 / N3 介面會從核網帶入。</li>
            <li>填 gNB 自己的 <b>N2 位址</b>，<b>要帶遮罩</b>，例如 <code>192.168.20.10/24</code>。它必須是那張網卡網路上沒人用的位址：不能是這台電腦自己的位址，也不能是別台機器正在用的。</li>
            <li>只有 N3 要走別的地方時才填 <b>N3 位址</b>；留空就和 N2 用同一個位址。</li>
            <li>按<B>儲存 profile</B>，再按<B>部署 ▾</B>。</li>
          </Steps>
          <Shot src={imgGnbExternalForm} alt="接到外部核網、有自己 N2 和 N3 位址的 gNB profile" marks={[
            <>它所屬的外部核網。</>,
            <>gNB 自己的 N2 位址，要帶遮罩。</>,
            <>它自己的 N3 位址（留空就用 N2 的）。</>,
          ]} />
          <p>實際上發生的事：fru-lab 讓 gNB 用你填的位址接上那張網卡的網路，而且有自己的網卡（MAC 位址），就像區網裡多插了一台機器。AMF 和 UPF 會在這些位址上看到它。其他部分，也就是它的 UE 連線、API 和 Xn，仍走 fru-lab 自己的網路。</p>
          <Careful>
            <ul>
              <li><b>在虛擬機上</b>（名稱像 <code>ens18</code> 的網卡通常就是），虛擬化平台要允許那張網卡有額外的 MAC 位址（常叫做混雜模式或 MAC 偽裝），否則 gNB 的封包會被丟掉。</li>
              <li>這台電腦自己 ping 不到 gNB 的 N2 / N3 位址。這種網路本來就是這樣，AMF 和其他機器連得到。</li>
              <li>AMF 最好和 gNB 的 N2 位址在同一個網路上。不在的話，gNB 會走這台電腦在那張網卡上的預設閘道。</li>
              <li>N2 用的是 SCTP：如果 gNB 連不上，先在這台電腦上執行一次 <code>sudo modprobe sctp</code>。</li>
            </ul>
          </Careful>
          <p>建立 gNB profile 時，你會選它屬於哪個核網。UE 則跟著它的 gNB。</p>
        </>
      ),
    },
    {
      id: 'twin',
      title: '地圖（數位分身）',
      body: (
        <>
          <p>打開 <Where path={['總覽']} to="/" />，把檢視從<b>拓樸</b>切換到<b>數位分身</b>。</p>
          <ul>
            <li>這是一張網格地圖。每個核網、資料網路、gNB 和 UE 都是一個帶圖示的點。</li>
            <li><b>拖曳</b>任何一個點就能移動它。它會對齊網格，並停在你放的位置（記在這個瀏覽器裡）。</li>
            <li><b>捲動滑鼠滾輪</b>縮放，拖曳空白背景平移，<B>置中</B>看到全部，<B>重設排版</B>把所有東西放回原位。</li>
            <li><b>圖層</b>面板（左上角）：勾選一個圖層就能顯示或隱藏它；<B>鎖定</B>可以避免不小心拖動某個圖層。</li>
            <li><b>比例尺</b>（底部的「1 格 =」）：一個網格有幾公尺。預設是 50 m。</li>
            <li>點一下 UE，右上角會顯示它的訊號卡。對 gNB 或 UE 按兩下會開啟它的終端機。</li>
          </ul>
          <Shot src={imgTwin} alt="數位分身地圖：核網、gNB 和 UE 在網格上，選取了一個 UE 並顯示它的訊號卡" marks={[
            <><b>圖層</b>：顯示、隱藏或鎖定 UE、gNB、核網、資料網路。</>,
            <><b>換手</b>：開關和它的設定（預設關閉）。</>,
            <>選取 UE 的卡片：它的 gNB、距離、訊號和無線電狀態。</>,
          ]} />
          <h3>訊號</h3>
          <p>每個 gNB 周圍的彩色光暈就是它的覆蓋範圍：中間最強，往外逐漸變弱。訊號是 <b>RSRP</b>，像真實的細胞一樣，從 gNB 的功率、頻率和環境的遮擋程度計算出來（在 gNB profile 的<b>無線電（模擬）</b>裡設定）。</p>
          <Shot src={imgGnbConfig} alt="gNB profile 的設定分頁，裡面有模擬的無線電設定" marks={[<><b>無線電（模擬）</b>：SSB 功率、頻率和路徑損耗指數。下面那一行顯示 100 m、500 m、1 km 處的訊號，以及覆蓋範圍到哪裡為止。</>]} />
          <table className={styles.tbl}>
            <thead><tr><th>RSRP</th><th>代表什麼</th></tr></thead>
            <tbody>
              <tr><td>−80 dBm 或更好</td><td>極佳</td></tr>
              <tr><td>−80 到 −90</td><td>良好</td></tr>
              <tr><td>−90 到 −100</td><td>普通</td></tr>
              <tr><td>−100 到 −124</td><td>差</td></tr>
              <tr><td>低於 −124</td><td>沒有覆蓋（UE 在地圖上會變淡）</td></tr>
            </tbody>
          </table>
          <Tip>地圖只是模擬無線電。把 UE 拖得很遠並不會讓它斷線；只會改變 fru-lab 算出來的數值，而這些數值對換手很重要。</Tip>
        </>
      ),
    },
    {
      id: 'handover',
      title: '換手：讓手機在基地台之間移動',
      body: (
        <>
          <p>開啟換手後，你在地圖上拖曳 UE 時，fru-lab 會持續觀察每個 UE 的訊號。當 UE 離開它的基地台、靠近另一個基地台時，fru-lab 會叫舊的基地台把 UE 交給新的基地台，而且是在 free-ran-ue 裡真的換手。</p>
          <h3>需要什麼</h3>
          <ul>
            <li>兩個<b>同一個切片</b>的 gNB，在<b>同一個核網</b>上執行，或是在<b>同一個 5GC 群組</b>的兩個核網上執行（見下方的<i>在兩個 AMF 之間換手</i>）。不相干的核網之間無法換手。</li>
            <li>這兩個 gNB 必須是由這個版本的 fru-lab 部署的（它會打開基地台之間的連線，叫做 Xn）。如果它們在更新前就已經在執行，請停止後再部署一次。</li>
            <li>v2.6.1 或更新版本的 free-ran-ue 映像（<Where path={['工具', '映像']} to="/images" />）。</li>
          </ul>
          <h3>試試看</h3>
          <Steps>
            <li>打開數位分身。在圖層面板裡的<b>換手</b>下方，勾選方框讓它顯示<b>開</b>。預設是關閉的。
              <Shot src={imgTwinSettings} alt="換手已開啟，量測設定已展開" marks={[
                <>開關：<b>開</b>。</>,
                <><b>A2 門檻</b>：什麼時候開始找更好的基地台。</>,
                <><b>觸發事件</b>：A3 或 A5，也就是判斷「另一個基地台比較好」的規則。</>,
                <><b>觸發時間</b>：規則要成立多久。</>,
              ]}>按<B>量測設定</B>就能看到這些。（這些圖片裡 A2 設為 −90 dBm，讓步驟比較容易看出來；預設值是 −100。）</Shot>
            </li>
            <li>點一下你的 UE，讓它的卡片顯示在右邊。</li>
            <li>把 UE 從它的 gNB 慢慢拖向另一個 gNB，一邊看卡片：
              <ul>
                <li><b>無線電狀態：已連線</b>：一切正常。</li>
                <li><b>量測中</b>：訊號變弱了；fru-lab 選了另一個 gNB 作為<b>目標</b>，會出現一條連到它的虛線。</li>
                <li><b>A3 已進入 … / 320 ms</b>：目標明顯比較好；fru-lab 會再等一下確認。</li>
                <li><b>換手中</b>：線變成實線；正在換手。</li>
              </ul>
            </li>
            <li>完成之後，UE 的無線電線（Uu）會跳到新的 gNB，而 <Where path={['總覽', '事件']} to="/events" />會顯示 <i>Handed over from … to …</i>（從 … 換手到 …）。</li>
          </Steps>
          <p>以下是一次真實的換手，一步一步來看：</p>
          <Shot src={imgTwinMeasuring} alt="UE 被拖離它的 gNB：量測中，有一條虛線連到目標">UE 被拖離它的 gNB 後，訊號掉到 A2 門檻以下。無線電狀態是<b>量測中</b>，另一個 gNB 是<b>目標</b>（那條虛線）。</Shot>
          <Shot src={imgTwinHandingOver} alt="UE 更靠近目標：A3 已維持 320 ms，換手中">更靠近目標後，目標的訊號明顯比較強（這裡是 −92.5 對 −97.8 dBm），所以 A3 成立，計數開始跑：<b>A3 已進入 1400 / 2560 ms</b>。如果 UE 一直停在原地直到計數達到觸發時間，換手就會開始；如果目標先變弱，計數就會重新開始。（這張圖把觸發時間設為 2560 ms，讓你看得到計數；預設的 320 ms 一眨眼就過了。）</Shot>
          <Shot src={imgTwinAfter} alt="換手之後：UE 由新的 gNB 服務" marks={[
            <>卡片上的<b>服務中的 gNB</b> 已經換成另一台，訊號恢復良好，無線電狀態為已連線。</>,
            <>事件：<i>Handed over from … to …</i>（從原本的 gNB 換手到新的 gNB；這行事件由後端產生，目前是英文）。</>,
          ]} />
          <Shot src={imgEventsHandover} alt="篩選出這次換手的事件頁面">完整經過都在<b>事件</b>裡（搜尋「換手」）：A3 成立、觸發換手、目標 gNB 透過 Xn 接受 UE、UE 收到換手指令並完成、fru-lab 記錄新的 gNB。整個過程中，UE 都保留著它的 IP 位址和網路連線。</Shot>
          <h3>在兩個 AMF 之間換手</h3>
          <p>大型的 5G 核網可以有不只一個 AMF，也就是基地台連接的那個部分。在 fru-lab 裡，每個 AMF 都是一個獨立的核網（例如第一個 AMF 叫 <i>core-a</i>，第二個叫 <i>core-b</i>）。要讓 UE 在它們的基地台之間移動：</p>
          <Steps>
            <li>到<Where path={['核網']} to="/core-network" />，編輯這兩個核網，把 <b>5GC 群組</b>設成一樣的名稱，例如核網的名字。第一個核網：點欄位、輸入新名稱後按 <b>Enter</b>。第二個核網：點欄位，從清單選剛才的名稱。然後分別儲存。列表的 <b>5GC 群組</b>欄會顯示哪些核網是同一套。</li>
            <li>在兩個核網的 gNB profile 裡設定不同的 <b>TAC</b>，這樣 UE 才知道自己移到了新的區域，並向新的 AMF 登記（mobility registration update）。</li>
            <li>用支援 N2 換手的 free-ran-ue 映像，在兩個核網上各部署一個 gNB，再照上面的步驟試試看。</li>
          </Steps>
          <Shot src={imgCoreGroup} alt="展開的核網 5GC 群組欄位" marks={[
            <>點欄位。在這裡輸入新的群組名稱，按 <b>Enter</b> 新增。</>,
            <>其他核網已在用的群組，點一下就選取。</>,
          ]} />
          <p>同一個核網的基地台之間，由舊的基地台直接把 UE 交給新的基地台（Xn）。在兩個 AMF 之間則要經過核網（N2）：舊的 AMF 把 UE 交給新的 AMF。這時事件會顯示 <i>Handed over from … to … over N2 (inter-AMF)</i>。</p>
          <h3>設定項目白話說明</h3>
          <p>按換手下方的<B>量測設定</B>。預設值是真實網路常用的數值，你不需要動它們。</p>
          <dl className={styles.glossary}>
            <dt>A2 門檻（A2 threshold）</dt><dd>「訊號變弱了。」低於這個值，fru-lab 就開始找更好的基地台。調高它（例如 −90）會更早開始找。</dd>
            <dt>觸發事件 A3</dt><dd>當另一個基地台明顯比較強時換手：比目前的基地台強 <b>A3 偏移</b>以上。</dd>
            <dt>觸發事件 A5</dt><dd>當目前的基地台比 <b>A5 門檻 1</b>差，而且另一個比 <b>A5 門檻 2</b>好時換手。</dd>
            <dt>遲滯（Hysteresis）</dt><dd>一點安全餘量，讓剛好站在交界處的 UE 不會來回跳。</dd>
            <dt>觸發時間（Time-to-trigger）</dt><dd>條件要持續成立多久，fru-lab 才會動作。避免訊號短暫晃動就造成換手。</dd>
            <dt>L3 濾波 k（L3 filter k）</dt><dd>讓訊號隨時間變得平滑。數值越高越平滑，但反應越慢。0 = 不平滑。</dd>
          </dl>
          <Tip>基地台彼此很近時，用預設值換手會發生得比較晚，因為在兩者中間訊號還算普通。把基地台拉開一點，或調高 A2 門檻。</Tip>
        </>
      ),
    },
    {
      id: 'terminal',
      title: '終端機',
      body: (
        <ul>
          <li>對執行中的 gNB 或 UE 按兩下（在拓樸或數位分身上），或在總覽的詳細資料裡按<B>開啟終端機</B>（在 free-ue 頁面上是<B>終端機</B>）。終端機會在總覽頁面的下方開啟。</li>
          <li>每個終端機都是一個分頁。把分頁拖到終端機區域的左半邊或右半邊，就能並排看兩個（最多四個）。拖曳分隔線可以調整大小，拖曳上緣可以讓區域變高。</li>
          <li>在 UE 裡面，它的行動網路連線是 <code>ueTun0</code> 介面：<code>ip -4 -br a</code> 會顯示它的 IP，<code>ping -I ueTun0 8.8.8.8</code> 會透過實驗室測試網際網路。</li>
          <li>輸入 <code>exit</code> 關閉一個終端機；<B>全部關閉</B>會把它們全部關掉。</li>
          <li><Shot src={imgTerminalSplit} alt="兩個並排的 UE 終端機" marks={[<>一個終端機分頁。把它拖到終端機區域的左半邊或右半邊…</>, <>…兩個終端機就會並排顯示。</>]} /></li>
        </ul>
      ),
    },
    {
      id: 'trouble',
      title: '遇到問題時',
      body: (
        <>
          <dl className={styles.faq}>
            <dt>按鈕是灰色的。</dt>
            <dd>把滑鼠移到它上面：它會告訴你原因。通常是它依賴的東西還沒執行（先部署核網再部署 gNB，先部署 gNB 再部署 UE），或是它上面還有東西在執行（先停止 UE，再停止它們的 gNB）。</dd>
            <dt>UE 一直停在「連線中」或變成紅色。</dt>
            <dd>最常見的原因是核網裡沒有對應的用戶。把 UE 的 IMSI 和金鑰拿去和 <Where path={['核網', 'free5GC', '用戶']} to="/core-network/lab" />比對。事件裡會顯示 <i>Registration Reject</i> 或 <i>Authentication Failure</i>。</dd>
            <dt>UE 是綠色的，但 ping 不通。</dt>
            <dd>請用 <code>ping -I ueTun0 …</code>：沒有加 <code>-I ueTun0</code> 的話，ping 不會經過實驗室。也確認核網的 UPF 是綠色的。</dd>
            <dt>gNB 連不上核網。</dt>
            <dd>事件會顯示<i>無法連到 AMF（N2）</i>。核網有在執行嗎？如果是外部核網：它的 N2 位址正確嗎？這台電腦連得到嗎？</dd>
            <dt>接到外部核網的 gNB 連不上。</dt>
            <dd>依序檢查：核網已經<b>啟用</b>；gNB 的 N2 位址有帶遮罩，而且在那個網路上沒人用；在虛擬機上，那張網卡允許額外的 MAC 位址；執行過 <code>sudo modprobe sctp</code>；AMF 接受這台 gNB（PLMN、TAC 和切片要和核網一致）。別忘了，這台電腦自己本來就 ping 不到 gNB 的位址。</dd>
            <dt>出現「…是主機自己的位址」或「…在同一個網路上」。</dt>
            <dd>gNB 的位址必須是它自己的，不能是這台電腦已經在用的。另外，N2 和 N3 在同一張網卡、同一個網路上時必須是同一個位址：N3 留空即可。</dd>
            <dt>表單說某個值已被占用。</dt>
            <dd>另一個 profile 已經用了那個名稱 / ID / IMSI。按訊息旁邊的建議值即可。</dd>
            <dt>換手失敗。</dt>
            <dd>看事件裡的那一行。<i>xn is off</i>：重新部署兩個 gNB。<i>HTTP 404</i>：free-ran-ue 映像比 v2.6.1 舊；在映像頁面按<B>更新</B>然後重新部署。<i>UE … not found</i>：UE 已經不在那個 gNB 上了。fru-lab 最多會重試三次。</dd>
            <dt>映像缺少或太舊。</dt>
            <dd><Where path={['工具', '映像']} to="/images" />→ <B>拉取缺少的映像</B>，或在該映像上按<B>更新</B>。執行中的容器會繼續用舊的映像，直到你停止並再部署一次。</dd>
            <dt>全部亂掉了。</dt>
            <dd>在總覽頁面按<B>全部拆除</B>。所有東西都會停止，你的 profile 會保留，可以從第 1 步重新開始。</dd>
          </dl>
        </>
      ),
    },
    {
      id: 'stop',
      title: '停止所有東西',
      body: (
        <ul>
          <li>總覽頁面上的<B>全部拆除</B>會先停止每個 UE，再停止每個 gNB，最後停止每個核網。它會先問你：
            <Shot src={imgTeardown} alt="全部拆除的確認對話框" />
          </li>
          <li>停止 fru-lab 本身（<code>make run</code> 的話按 Ctrl+C，容器的話用 <code>docker compose down</code>）也會停止整個實驗室並移除它的網路。你的 profile、核網和設定都會儲存起來，下次啟動時就會回來。</li>
        </ul>
      ),
    },
  ],
}

export default zhTW

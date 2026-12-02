import styles from '../guide.module.css'
import { B, Careful, Shot, Steps, Tip, Where, type GuideContent } from '../parts'
import imgAddresses from '../img/en/addresses.webp'
import imgCoreExternalForm from '../img/en/core-external-form.webp'
import imgCoreGroup from '../img/en/core-group.webp'
import imgGnbExternalForm from '../img/en/gnb-external-form.webp'
import imgLanguage from '../img/en/language.webp'
import imgCores from '../img/en/cores.webp'
import imgEvents from '../img/en/events.webp'
import imgEventsHandover from '../img/en/events-handover.webp'
import imgFree5gc from '../img/en/free5gc.webp'
import imgGnbConfig from '../img/en/gnb-config.webp'
import imgGnbNew from '../img/en/gnb-new.webp'
import imgGnbs from '../img/en/gnbs.webp'
import imgImages from '../img/en/images.webp'
import imgOverview from '../img/en/overview.webp'
import imgSubscriberNew from '../img/en/subscriber-new.webp'
import imgSubscribers from '../img/en/subscribers.webp'
import imgTeardown from '../img/en/teardown.webp'
import imgTerminal from '../img/en/terminal.webp'
import imgTerminalSplit from '../img/en/terminal-split.webp'
import imgTwin from '../img/en/twin.webp'
import imgTwinAfter from '../img/en/twin-after.webp'
import imgTwinHandingOver from '../img/en/twin-handing-over.webp'
import imgTwinMeasuring from '../img/en/twin-measuring.webp'
import imgTwinSettings from '../img/en/twin-settings.webp'
import imgUeDeployMenu from '../img/en/ue-deploy-menu.webp'
import imgUeNew from '../img/en/ue-new.webp'

// The guide in English. zh-TW.tsx is the same guide in Traditional Chinese
// and must keep the same chapter ids. The button chips (<B>) quote the UI's
// labels exactly, and the screenshots show the English UI.

const en: GuideContent = {
  crumb: 'Guide',
  tocTitle: 'Guide',
  tocAria: 'Guide chapters',
  title: 'fru-lab guide',
  intro: <>Everything you need, from zero. New here? Read <b>What is fru-lab?</b> and then follow <b>Your first lab, step by step</b>. It takes about ten minutes.</>,
  labels: { tip: 'Tip', careful: 'Careful', openFullSize: 'Open full size' },
  chapters: [
    {
      id: 'what',
      title: 'What is fru-lab?',
      body: (
        <>
          <p>fru-lab lets you build a small, fake 5G mobile network on this computer, from your browser, without writing a single config file.</p>
          <p>A real mobile network has three big parts. fru-lab gives you all three, each one running as a Docker container:</p>
          <div className={styles.chain} aria-label="UE to gNB to core to the internet">
            <span><b>UE</b><i>the phone</i></span>
            <em>radio (Uu)</em>
            <span><b>gNB</b><i>the cell tower</i></span>
            <em>N2 · N3</em>
            <span><b>Core</b><i>the operator's brain</i></span>
            <em>N6</em>
            <span><b>DN</b><i>the internet</i></span>
          </div>
          <ul>
            <li>The <b>core</b> is <b>free5GC</b>. It decides who may use the network, gives phones an IP address and sends their traffic out.</li>
            <li>The <b>gNB</b> (the cell tower) and the <b>UE</b> (the phone) are <b>free-ran-ue</b>.</li>
            <li>When everything is up, a UE gets an IP address and you can open a terminal inside it and <code>ping</code> the internet through your fake network.</li>
          </ul>
          <p>You do everything by clicking. fru-lab writes the configs, picks the IP addresses and starts the containers for you. This is what a running lab looks like:</p>
          <Shot src={imgOverview} alt="The Overview page with a running lab: four UEs, four gNBs, two cores and the internet" marks={[
            <>The menu. <b>Lab</b> holds the things you build; <b>Tools</b> holds helpers, including this guide.</>,
            <><b>Topology</b> / <b>Twin</b>: the lab as a diagram, or as a map.</>,
            <><B>Tear down</B>: stop everything.</>,
            <><b>Events</b>: what just happened, in plain words.</>,
          ]}>Phones on the left, towers in the middle, cores, then the internet on the right. Green means running.</Shot>
        </>
      ),
    },
    {
      id: 'words',
      title: 'Words you will see',
      body: (
        <>
          <p>You do not need to memorise these. Come back here when a word confuses you.</p>
          <dl className={styles.glossary}>
            <dt>Core / core network</dt><dd>The operator's central system (free5GC). Without a running core nothing else works.</dd>
            <dt>AMF</dt><dd>The part of the core that lets phones in (registration). gNBs talk to it over <b>N2</b>.</dd>
            <dt>UPF</dt><dd>The part of the core that carries the phones' data. gNBs send data to it over <b>N3</b>.</dd>
            <dt>gNB</dt><dd>A 5G cell tower (base station).</dd>
            <dt>UE</dt><dd>"User Equipment": a phone.</dd>
            <dt>Subscriber</dt><dd>A SIM card the core knows about. A UE can only join if the core has a subscriber with the same IMSI and keys.</dd>
            <dt>IMSI</dt><dd>The phone's ID number, like <code>imsi-208930000000001</code>: country code (208), network code (93) and the rest (MSIN).</dd>
            <dt>Profile</dt><dd>A saved recipe for one gNB or one UE. One profile = one gNB or one UE. You must save a profile before you can start it.</dd>
            <dt>Deploy / Stop</dt><dd>Start / stop the containers.</dd>
            <dt>Uu, N2, N3, N6</dt><dd>Names of the links: Uu is the radio between phone and tower, N2 and N3 go from tower to core, N6 from core to the internet.</dd>
            <dt>DN</dt><dd>"Data Network": where the phone's traffic goes, usually called <code>internet</code>.</dd>
            <dt>Slice (SST / SD)</dt><dd>A virtual network inside the network. A UE and its gNB must be on the same slice.</dd>
            <dt>RSRP</dt><dd>How strong the signal is, in dBm. Always negative: −80 is great, −100 is weak, −124 is no signal.</dd>
            <dt>Handover</dt><dd>Moving a phone from one tower to another without dropping it, like when you drive down a road.</dd>
            <dt>Network interface</dt><dd>A network card of this computer, like <code>ens18</code> or <code>eth0</code>: the plug a network cable (or a virtual one) goes into.</dd>
            <dt>Prefix length</dt><dd>The <code>/24</code> after an address: how big its network is. <code>192.168.20.10/24</code> means "address .10 in the network 192.168.20.0 – 192.168.20.255". Use the same one as the other machines on that network.</dd>
          </dl>
        </>
      ),
    },
    {
      id: 'before',
      title: 'Before you start',
      body: (
        <>
          <h3>Start fru-lab</h3>
          <p>Docker must be running on this computer. Then start fru-lab one of two ways (pick one, never both):</p>
          <ul>
            <li><b>From the source</b>: in the fru-lab folder, run <code>make</code> once to build it, then <code>make run</code>. Stop it with Ctrl+C.</li>
            <li><b>As a container</b>: in the <code>docker</code> folder, run <code>docker compose up -d</code>. Stop it with <code>docker compose down</code>.</li>
          </ul>
          <p>Open <code>http://&lt;this computer's address&gt;:8888</code> in a browser and sign in with the account in fru-lab's <code>config.yaml</code> (<code>admin</code> / <code>frulab</code> unless someone changed it).</p>
          <h3>Pick your language</h3>
          <p>The button at the bottom of the menu switches between English and 中文 (also at the top right of the sign-in page). fru-lab remembers your choice.</p>
          <Shot src={imgLanguage} alt="The language button at the bottom of the menu" marks={[<>Press it to switch the whole app to the other language.</>]} />
          <h3>Check the images</h3>
          <Steps>
            <li>If the status at the top right says the API is down, fru-lab itself is not running.</li>
            <li>Open <Where path={['Tools', 'Images']} to="/images" />. Every image should say <b>PULLED</b>. If any is missing, press <B>Pull missing</B> at the top and wait. The first pull can take a few minutes.
              <Shot src={imgImages} alt="The Images page listing every Docker image fru-lab uses" marks={[
                <><B>Pull missing</B> downloads every image that is not on this computer yet.</>,
                <><B>Update</B> downloads the newest version of one image (<B>Clear</B> removes it).</>,
                <><b>PULLED</b>: the image is here, ready to use.</>,
              ]} />
            </li>
            <li>That's it. You are ready.</li>
          </Steps>
          <Careful>Never start a second copy of fru-lab on the same computer (for example <code>make run</code> while the container runs). When any copy stops, it stops <b>every</b> lab container on the machine, including the ones the other copy started. Even a copy that fails to start, because the first one already uses port 8888, does this when it exits.</Careful>
        </>
      ),
    },
    {
      id: 'first-lab',
      title: 'Your first lab, step by step',
      body: (
        <>
          <p>Do these five steps in this order. The order matters: phone needs tower, tower needs core.</p>
          <h3>1. Start the core</h3>
          <Steps>
            <li>Open <Where path={['Core Network', 'free5GC']} to="/core-network/lab" />.</li>
            <li>Press <B>Deploy Basic</B> on the right. (Once it runs, the same button says <B>Stop core</B>.)</li>
            <li>Wait until every network function (AMF, SMF, UPF, …) says RUNNING. This takes about half a minute.</li>
          </Steps>
          <Shot src={imgFree5gc} alt="The free5GC page with all twelve network functions running" marks={[
            <>The <b>Subscribers</b> tab, for step 2.</>,
            <>The deploy button: <B>Deploy Basic</B> while stopped, <B>Stop core</B> while running. It is greyed out (with the yellow note above it) while gNBs still use the core.</>,
            <>Every network function of the core. All of them should be RUNNING.</>,
          ]} />
          <h3>2. Add a subscriber (the SIM card)</h3>
          <Steps>
            <li>On the same free5GC page, open the <b>Subscribers</b> tab at the top.</li>
            <li>Press <B>Add subscriber</B>. The form is already filled with free5GC's test SIM (<code>imsi-208930000000001</code>). Do not change anything.</li>
            <li>Press <B>Create</B> at the bottom of the form.</li>
          </Steps>
          <Shot src={imgSubscribers} alt="The Subscribers tab with its Add subscriber and Add in bulk buttons" marks={[
            <><B>Add subscriber</B>: one SIM.</>,
            <><B>Add in bulk</B>: many SIMs whose IMSI counts up.</>,
          ]} />
          <Shot src={imgSubscriberNew} alt="The new subscriber form, already filled with free5GC's test SIM">The form starts with free5GC's test SIM. The UE profile's defaults match it, so just press <B>Create</B>.</Shot>
          <h3>3. Create and start a gNB (the tower)</h3>
          <Steps>
            <li>Open <Where path={['free-ran (gNB)']} to="/free-ran" />.</li>
            <li>Press <B>+ New</B>. Leave every field as it is, it already points at the free5GC you started. Give it a name if you like.</li>
            <li>If a field turns red, another profile already uses that value: press the <B>use …</B> button under it to take the suggested free one.</li>
            <li>Press <B>Save profile</B>, then <B>Deploy ▾</B> at the end of its row and pick the core.</li>
            <li>Wait for the green dot. On the Overview you will see a line from the gNB to the core labelled <b>N2 · N3</b>.</li>
          </Steps>
          <Shot src={imgGnbNew} alt="The new gNB profile form, with a gNB ID that is already taken and the suggested free one" marks={[
            <><B>Cancel</B> throws the new profile away.</>,
            <>A taken value (here the gNB ID) is red; <B>use 000318</B> fills in a free one.</>,
            <><B>Save profile</B> works once nothing is red.</>,
          ]} />
          <h3>4. Create and start a UE (the phone)</h3>
          <Steps>
            <li>Open <Where path={['free-ue (UE)']} to="/free-ue" />.</li>
            <li>Press <B>+ New</B>. The defaults match the subscriber you added in step 2. Leave them.</li>
            <li>Press <B>Save profile</B>, then <B>Deploy ▾</B> and pick the gNB from step 3.</li>
          </Steps>
          <Shot src={imgUeNew} alt="The new UE profile form" marks={[<><B>Cancel</B></>, <>A taken IMSI and the free one to use instead.</>, <><B>Save profile</B></>]} />
          <Shot src={imgUeDeployMenu} alt="A stopped UE's Deploy menu listing the gNBs it can attach to" marks={[
            <><B>Deploy ▾</B> on a stopped UE (in its row, or at the top of its details).</>,
            <>Where to attach it: the gNB saved in its profile, <b>Auto</b> (any running gNB on its slice), or one gNB by name.</>,
          ]} />
          <h3>5. Check it works</h3>
          <Steps>
            <li>Open the <Where path={['Overview']} to="/" />. The UE should turn green and show an IP address like <code>10.60.0.1</code>.</li>
            <li>Double-click the UE. A terminal opens at the bottom.</li>
            <li>Type <code>ping -c 3 -I ueTun0 8.8.8.8</code> and press Enter. If you see replies, your fake phone is on the internet through your fake network.</li>
            <li>Type <code>exit</code> to close the terminal.</li>
          </Steps>
          <Shot src={imgTerminal} alt="A UE's terminal under the topology, with a ping through the lab" marks={[<>The UE's terminal. <code>ueTun0</code> is its mobile connection; the replies came back through the gNB, the core and out to the internet.</>]} />
          <Tip>Something stuck? Look at <Where path={['Overview', 'Events']} to="/events" />. It tells you in plain words what happened, step by step, and what failed.</Tip>
        </>
      ),
    },
    {
      id: 'pages',
      title: 'The pages, one by one',
      body: (
        <>
          <h3>Overview</h3>
          <ul>
            <li><b>Topology</b>: a diagram of everything that runs. Each core is a row: UEs → gNBs → core → data network. Click a node to see its details on the right; double-click a running gNB or UE to open a terminal.</li>
            <li><b>Twin</b>: the same lab as points on a map, so you can place towers and phones and see the signal. See <i>The map (Twin)</i> below.</li>
            <li><b>Events</b>: everything that happened, as readable sentences. Search, filter by warnings / errors, sort by any column.
              <Shot src={imgEvents} alt="The Events page: a searchable table of everything that happened" />
            </li>
            <li><b>Logs</b>: the raw output of every container, for when Events is not enough.</li>
            <li><B>Tear down</B> (top right, only when something runs): stops everything, in the right order. Your profiles are kept.</li>
          </ul>
          <h3>Core Network</h3>
          <ul>
            <li>The list of cores. <b>free5GC</b> is the lab core fru-lab runs for you.</li>
            <li>You can add more: a second free5GC on this computer, or an <b>external</b> core somewhere else on your network. See <i>More than one core</i>.</li>
            <li>Each free5GC has its own <b>Subscribers</b> tab.</li>
          </ul>
          <h3>free-ran (gNB) and free-ue (UE)</h3>
          <ul>
            <li>Left: the list of profiles. Right: the selected one, with a <b>Status</b> tab (is it running, its addresses) and a <b>Config</b> tab (edit it, see the exact config file it will use).</li>
            <li>Top of the list: <B>+ New</B>, <B>Bulk create</B>, search, and a filter for running ones.</li>
            <li>Tick rows to deploy or delete many at once. <B>Start all stopped</B> / <B>Stop all</B> do what they say.</li>
            <li>Every row ends with its own <B>Deploy ▾</B> / <B>Stop</B>.</li>
            <li>Click a column header to sort by it.</li>
          </ul>
          <Shot src={imgGnbs} alt="The gNB page: the list of gNB profiles on the left, the selected one on the right" marks={[
            <><B>+ New</B> profile. The number next to it is how many <B>Bulk create</B> makes.</>,
            <><B>Bulk create</B>: many profiles from the selected one.</>,
            <>The row's own <B>Stop</B> (or <B>Deploy ▾</B> when stopped).</>,
            <><B>Duplicate</B>: a copy to change.</>,
            <>The <b>Config</b> tab: edit the profile and see its exact config file.</>,
            <>A yellow note says why something is not possible right now: here the gNB can't stop while a UE uses it.</>,
          ]} />
          <h3>Tools</h3>
          <ul>
            <li><b>Images</b>: the Docker images fru-lab uses. Download (<B>Pull missing</B>, <B>Update</B>) or remove (<B>Clear</B>) them.</li>
            <li><b>Addresses</b>: every IP address fru-lab handed out and to whom. You never have to type a lab IP yourself; this page is just to look.
              <Shot src={imgAddresses} alt="The Addresses page: each address pool and who holds which address" />
            </li>
            <li><b>Guide</b>: this page.</li>
          </ul>
        </>
      ),
    },
    {
      id: 'profiles',
      title: 'Profiles: one recipe per gNB or UE',
      body: (
        <>
          <ul>
            <li>A <b>gNB profile</b> is exactly one gNB. A <b>UE profile</b> is exactly one UE. Ten phones = ten UE profiles.</li>
            <li>Nothing can be deployed without a saved profile.</li>
            <li><B>Duplicate</B> (in the detail on the right) copies a profile so you can change a few fields. Fields that must be unique (name, gNB ID, IMSI, …) are checked: if you pick one that is taken, fru-lab says so and suggests the next free value. Press the suggestion to use it.</li>
            <li><B>Bulk create</B> makes many profiles from one in a go. For UEs the IMSI counts up (…001, …002, …). For gNBs the gNB ID counts up.</li>
            <li>Each gNB profile remembers which core it goes to; each UE profile remembers which gNB it goes to. Bulk <B>Deploy selected</B> uses those. A row's own <B>Deploy ▾</B> asks you each time.</li>
          </ul>
          <Careful>Bulk-created UEs need subscribers too. On the Subscribers page, press <B>Add in bulk</B> to create subscribers with the same IMSIs (they count up the same way).</Careful>
        </>
      ),
    },
    {
      id: 'more',
      title: 'More gNBs, more UEs',
      body: (
        <>
          <Steps>
            <li>Make a second gNB profile: select the first one, press <B>Duplicate</B>, accept the suggested gNB ID, save.</li>
            <li>Deploy it. fru-lab gives it its own addresses automatically.</li>
            <li>When you deploy a UE, pick which gNB it should use. Or leave it on automatic.</li>
          </Steps>
          <p>You will now see two towers on the Overview, each with its own phones.</p>
          <Tip>A gNB cannot be stopped while a UE on it still runs, and a core cannot be stopped while a gNB on it runs. The buttons are greyed out and tell you why. Stop from the phone end first, or just use <B>Tear down</B>.</Tip>
        </>
      ),
    },
    {
      id: 'cores',
      title: 'More than one core',
      body: (
        <>
          <p>Open <Where path={['Core Network']} to="/core-network" /> and press <B>+ Add network</B>. There are two kinds.</p>
          <Shot src={imgCores} alt="The Core Network list with its + Add network button" marks={[<><B>+ Add network</B>: a new core.</>, <>The <b>5GC group</b> of each core. Cores with the same group are AMFs of one 5G core.</>]} />
          <h3>A second free5GC on this computer</h3>
          <p>Pick the kind <b>free5GC</b> and give it a name. fru-lab picks all its addresses. Press <B>Deploy ▾</B> on its row to start it. It has its own Subscribers, and its gNBs are on its own network.</p>
          <h3>A core somewhere else (external core)</h3>
          <p>For a 5G core that runs on another machine. The gNBs stay here and connect to it through a network card of this computer.</p>
          <Steps>
            <li>Pick the kind <b>External core</b> and give it a name.</li>
            <li>Type the core's <b>N2 IP</b> (its AMF) and pick the <b>N2 interface</b>: the network card of this computer that reaches that address.</li>
            <li>Type its <b>N3 IP</b> (its UPF) and pick the <b>N3 interface</b> the same way. It is often the same card.</li>
            <li>Leave <b>5GC group</b> at <i>none</i>, unless this core is another AMF of a 5G core you already added (see <i>Between two AMFs</i> under Handover).</li>
            <li>Press <B>Add network</B>, then <B>Enable</B> on its row.</li>
          </Steps>
          <Shot src={imgCoreExternalForm} alt="The new external core form" marks={[
            <>The kind: <b>External core</b>.</>,
            <>The core's AMF address (N2).</>,
            <>The network card that reaches the AMF. The list shows this computer's cards.</>,
            <>The core's UPF address (N3).</>,
            <>The network card that reaches the UPF.</>,
            <>The <b>5GC group</b>. Leave it at <i>none</i> for a core of its own.</>,
            <><B>Add network</B> saves it.</>,
          ]} />
          <h3>A gNB on the external core</h3>
          <Steps>
            <li>On <Where path={['free-ran (gNB)']} to="/free-ran" />, press <B>+ New</B> and pick the external core as its core network. Its N2 / N3 interfaces come from the core.</li>
            <li>Type the gNB's own <b>N2 address</b>, <b>with its prefix length</b>, like <code>192.168.20.10/24</code>. It must be a free address on that card's network: not this computer's own address, and not one another machine uses.</li>
            <li>Type an <b>N3 address</b> only if N3 goes somewhere else; empty means the same address as N2.</li>
            <li><B>Save profile</B>, then <B>Deploy ▾</B>.</li>
          </Steps>
          <Shot src={imgGnbExternalForm} alt="A gNB profile on an external core with its own N2 and N3 addresses" marks={[
            <>The external core it belongs to.</>,
            <>The gNB's own N2 address, with its prefix length.</>,
            <>Its own N3 address (or empty for the N2 one).</>,
          ]} />
          <p>What happens: fru-lab plugs the gNB into that card's network at the address you typed, with a network card (MAC address) of its own, as if another machine were plugged into the same LAN. The AMF and UPF see it at those addresses. Everything else, its UEs, its API and Xn, stays on fru-lab's own networks.</p>
          <Careful>
            <ul>
              <li><b>On a virtual machine</b> (a card named like <code>ens18</code> usually is one), the virtualization platform must allow extra MAC addresses on that card (often called promiscuous mode or MAC spoofing), or the gNB's packets are dropped.</li>
              <li>This computer itself cannot ping the gNB's N2 / N3 address. That is normal for this kind of network; the AMF and other machines can.</li>
              <li>The AMF should be on the same network as the gNB's N2 address. If it is not, the gNB goes through this computer's default gateway on that card.</li>
              <li>N2 uses SCTP: run <code>sudo modprobe sctp</code> once on this computer if the gNB cannot connect.</li>
            </ul>
          </Careful>
          <p>When you create a gNB profile, you choose which core it belongs to. A UE follows its gNB.</p>
        </>
      ),
    },
    {
      id: 'twin',
      title: 'The map (Twin)',
      body: (
        <>
          <p>Open the <Where path={['Overview']} to="/" /> and switch the view from <b>Topology</b> to <b>Twin</b>.</p>
          <ul>
            <li>It is a grid map. Every core, data network, gNB and UE is a point with its icon.</li>
            <li><b>Drag</b> any point to move it. It snaps to the grid and stays where you put it (in this browser).</li>
            <li><b>Scroll</b> to zoom, drag the empty background to pan, <B>Fit</B> to see everything, <B>Reset layout</B> to put everything back.</li>
            <li><b>Layers</b> panel (top left): tick a layer to show or hide it; <B>lock</B> stops a layer from being dragged by accident.</li>
            <li><b>Scale</b> (bottom): how many metres one grid cell is. Default 50 m.</li>
            <li>Click a UE to see its signal card (top right). Double-click a gNB or UE to open its terminal.</li>
          </ul>
          <Shot src={imgTwin} alt="The Twin map: cores, gNBs and UEs on a grid, a UE selected with its signal card" marks={[
            <><b>Layers</b>: show, hide or lock UEs, gNBs, cores, data networks.</>,
            <><b>Handover</b>: the switch and its settings (off by default).</>,
            <>The selected UE's card: its gNB, distance, signal and radio state.</>,
          ]} />
          <h3>The signal</h3>
          <p>The coloured glow around each gNB is its coverage: strong in the middle, fading out. The signal is <b>RSRP</b>, computed like a real cell from the gNB's power, frequency and how much the environment blocks it (set in the gNB profile under <b>Radio (simulated)</b>).</p>
          <Shot src={imgGnbConfig} alt="A gNB profile's Config tab with its simulated radio settings" marks={[<><b>Radio (simulated)</b>: SSB power, frequency and path-loss exponent. The line under it shows the signal at 100 m, 500 m, 1 km and where coverage ends.</>]} />
          <table className={styles.tbl}>
            <thead><tr><th>RSRP</th><th>What it means</th></tr></thead>
            <tbody>
              <tr><td>−80 dBm or better</td><td>excellent</td></tr>
              <tr><td>−80 to −90</td><td>good</td></tr>
              <tr><td>−90 to −100</td><td>fair</td></tr>
              <tr><td>−100 to −124</td><td>poor</td></tr>
              <tr><td>under −124</td><td>no coverage (the UE fades on the map)</td></tr>
            </tbody>
          </table>
          <Tip>The map only simulates the radio. Moving a UE far away does not disconnect it; it only changes what fru-lab computes, and that matters for handover.</Tip>
        </>
      ),
    },
    {
      id: 'handover',
      title: 'Handover: moving a phone between towers',
      body: (
        <>
          <p>With handover on, fru-lab watches every UE's signal while you drag it on the map. When the UE walks away from its tower and closer to another one, fru-lab tells the old tower to hand the UE over to the new one, for real, inside free-ran-ue.</p>
          <h3>What you need</h3>
          <ul>
            <li>Two gNBs with the <b>same slice</b>, running on the <b>same core</b>, or on two cores of the <b>same 5GC group</b> (see <i>Between two AMFs</i> below). Handover between unrelated cores is not possible.</li>
            <li>The gNBs must have been deployed by this version of fru-lab (it switches on the link between towers, called Xn). If they were running before, stop and deploy them again.</li>
            <li>A free-ran-ue image of v2.6.1 or newer (<Where path={['Tools', 'Images']} to="/images" />).</li>
          </ul>
          <h3>Try it</h3>
          <Steps>
            <li>Open the Twin. In the Layers panel, under <b>Handover</b>, tick the box so it says <b>on</b>. It is off by default.
              <Shot src={imgTwinSettings} alt="Handover switched on with its measurement settings open" marks={[
                <>The switch: <b>on</b>.</>,
                <><b>A2 threshold</b>: when to start looking for a better tower.</>,
                <><b>Trigger event</b>: A3 or A5, the rule for "the other tower is better".</>,
                <><b>Time-to-trigger</b>: how long the rule must hold.</>,
              ]}>Press <B>measurement settings</B> to see these. (In these pictures A2 is −90 dBm so the steps are easy to see; the default is −100.)</Shot>
            </li>
            <li>Click your UE so its card shows on the right.</li>
            <li>Drag the UE slowly from its gNB towards the other gNB. Watch the card:
              <ul>
                <li><b>Radio state: connected</b>: all fine.</li>
                <li><b>measuring</b>: the signal got weak; fru-lab picked the other gNB as <b>Target</b> (a dashed line appears to it).</li>
                <li><b>A3 entered … / 320 ms</b>: the target is clearly better; fru-lab waits a moment to be sure.</li>
                <li><b>handing over</b>: the line goes solid; the handover is happening.</li>
              </ul>
            </li>
            <li>When it is done, the UE's radio line (Uu) jumps to the new gNB, and <Where path={['Overview', 'Events']} to="/events" /> says <i>Handed over from … to …</i>.</li>
          </Steps>
          <p>Here is a real handover, step by step:</p>
          <Shot src={imgTwinMeasuring} alt="The UE dragged away from its gNB: measuring, with a dashed line to its target">Dragged away from its gNB, the UE's signal fell under the A2 threshold. Radio state is <b>measuring</b> and the other gNB is the <b>Target</b> (the dashed line).</Shot>
          <Shot src={imgTwinHandingOver} alt="The UE closer to the target: A3 held for 320 ms, handing over">Closer to the target, it is now clearly stronger (here −92.5 against −97.8 dBm), so A3 holds and its counter runs: <b>A3 entered 1400 / 2560 ms</b>. If the UE stays put until the counter reaches the time-to-trigger, the handover starts; if the target gets weaker first, the counter starts over. (This picture uses a 2560 ms time-to-trigger so the counter can be seen; the default 320 ms is over in a blink.)</Shot>
          <Shot src={imgTwinAfter} alt="After the handover: the UE served by the new gNB" marks={[
            <>The card's <b>Serving gNB</b> is now the other gNB, the signal is good again and the radio state is connected.</>,
            <>The event: <i>Handed over from … to …</i>, from its old gNB to the new one.</>,
          ]} />
          <Shot src={imgEventsHandover} alt="The Events page filtered to the handover">The whole story in <b>Events</b> (search "hand"): A3 held, handover triggered, the target gNB accepts the UE over Xn, the UE gets the handover command and completes it, fru-lab records the new gNB. The UE kept its IP address and its internet connection the whole time.</Shot>
          <h3>Between two AMFs</h3>
          <p>A big 5G core can have more than one AMF, the part the towers talk to. In fru-lab each AMF is its own core network (for example <i>core-a</i> for the first AMF and <i>core-b</i> for the second). To let UEs move between their towers:</p>
          <Steps>
            <li>In <Where path={['Core Network']} to="/core-network" />, edit both core networks and give them the same <b>5GC group</b>, for example the name of the core. On the first one, click the field, type the new name and press <b>Enter</b>. On the second one, click the field and pick that name from the list. Save each. The list's <b>5GC group</b> column shows which cores belong together.</li>
            <li>Give the towers on the two cores different <b>TAC</b>s in their gNB profiles, so the UE knows it moved to a new area and tells the new AMF (a mobility registration update).</li>
            <li>Deploy a gNB on each core with a free-ran-ue image that supports N2 handover, then try it as above.</li>
          </Steps>
          <Shot src={imgCoreGroup} alt="The 5GC group field of a core, open" marks={[
            <>Click the field. Type a new group name here and press <b>Enter</b> to add it.</>,
            <>A group another core already uses. Click it to pick it.</>,
          ]} />
          <p>Between towers of one core, the old tower hands the UE over directly (Xn). Between two AMFs it goes through the core (N2): the old AMF passes the UE to the new one. The event then says <i>Handed over from … to … over N2 (inter-AMF)</i>.</p>
          <h3>The settings, in plain words</h3>
          <p>Press <B>measurement settings</B> under Handover. The defaults are what real networks commonly use; you do not have to touch them.</p>
          <dl className={styles.glossary}>
            <dt>A2 threshold</dt><dd>"The signal is getting weak." Below this, fru-lab starts looking for a better tower. Raise it (e.g. −90) to start looking earlier.</dd>
            <dt>Trigger event A3</dt><dd>Hand over when another tower is clearly stronger: by the <b>A3 offset</b> (dB) more than the current one.</dd>
            <dt>Trigger event A5</dt><dd>Hand over when the current tower is worse than <b>threshold1</b> AND the other one is better than <b>threshold2</b>.</dd>
            <dt>Hysteresis</dt><dd>A small safety margin so a UE standing right at the border does not jump back and forth.</dd>
            <dt>Time-to-trigger</dt><dd>How long the condition must stay true before fru-lab acts. Stops a quick wobble from causing a handover.</dd>
            <dt>L3 filter k</dt><dd>Smooths the signal over time. Higher = smoother but slower to react. 0 = no smoothing.</dd>
          </dl>
          <Tip>Handover happens late with the defaults when towers are close together, because the signal is still fair halfway between them. Move the towers apart, or raise the A2 threshold.</Tip>
        </>
      ),
    },
    {
      id: 'terminal',
      title: 'Terminals',
      body: (
        <ul>
          <li>Double-click a running gNB or UE (on Topology or Twin), or press <B>Open terminal</B> in its details on the Overview (<B>Terminal</B> on the free-ue page). A terminal opens at the bottom of the Overview.</li>
          <li>Each terminal is a tab. Drag a tab onto the left or right half of the terminal area to see two (up to four) side by side. Drag the dividers to resize, the top edge to make the area taller.</li>
          <li>Inside a UE, its mobile connection is the <code>ueTun0</code> interface: <code>ip -4 -br a</code> shows its IP, <code>ping -I ueTun0 8.8.8.8</code> tests the internet through the lab.</li>
          <li>Type <code>exit</code> to close a terminal; <B>close all</B> closes them all.</li>
          <li><Shot src={imgTerminalSplit} alt="Two UE terminals side by side" marks={[<>A terminal tab. Drag it onto the left or right half of the terminal area…</>, <>…and both terminals show side by side.</>]} /></li>
        </ul>
      ),
    },
    {
      id: 'trouble',
      title: 'When something does not work',
      body: (
        <>
          <dl className={styles.faq}>
            <dt>A button is greyed out.</dt>
            <dd>Hover over it: it says why. Usually something it depends on is not running yet (deploy the core before gNBs, a gNB before UEs), or something on top of it still runs (stop UEs before their gNB).</dd>
            <dt>The UE stays "connecting" or turns red.</dt>
            <dd>Most often the core has no matching subscriber. Check the UE's IMSI and keys against <Where path={['Core Network', 'free5GC', 'Subscribers']} to="/core-network/lab" />. Events will say <i>Registration Reject</i> or <i>Authentication Failure</i>.</dd>
            <dt>The UE is green but ping fails.</dt>
            <dd>Use <code>ping -I ueTun0 …</code>: without <code>-I ueTun0</code> the ping does not go through the lab. Check the core's UPF is green.</dd>
            <dt>The gNB does not connect to the core.</dt>
            <dd>Events says <i>Cannot reach the AMF</i>. Is the core running? For an external core: is its N2 address right and reachable from this computer?</dd>
            <dt>A gNB on an external core does not connect.</dt>
            <dd>Check, in this order: the core is <b>enabled</b>; the gNB's N2 address has its prefix length and is free on that network; on a VM, extra MAC addresses are allowed on the card; <code>sudo modprobe sctp</code> was run; the AMF accepts this gNB (its PLMN, TAC and slice match the core's). Remember this computer itself cannot ping the gNB's address.</dd>
            <dt>"… is the host's own address" or "… on one network".</dt>
            <dd>The gNB's address must be its own, not one this computer has. And N2 and N3 on the same card and network must be the same address: leave N3 empty.</dd>
            <dt>A form says a value is taken.</dt>
            <dd>Another profile uses that name / ID / IMSI. Press the suggested value next to the message.</dd>
            <dt>Handover failed.</dt>
            <dd>Read the Events line. <i>xn is off</i>: redeploy both gNBs. <i>HTTP 404</i>: the free-ran-ue image is older than v2.6.1; <B>Update</B> it on the Images page and redeploy. <i>UE … not found</i>: the UE was not attached to that gNB any more. fru-lab tries again up to three times.</dd>
            <dt>An image is missing or old.</dt>
            <dd><Where path={['Tools', 'Images']} to="/images" /> → <B>Pull missing</B>, or <B>Update</B> on the image. Running containers keep the old image until you stop and deploy them again.</dd>
            <dt>Everything is a mess.</dt>
            <dd>Press <B>Tear down</B> on the Overview. Everything stops, your profiles stay, and you can start again from step 1.</dd>
          </dl>
        </>
      ),
    },
    {
      id: 'stop',
      title: 'Stopping everything',
      body: (
        <ul>
          <li><B>Tear down</B> on the Overview stops every UE, then every gNB, then every core. It asks first:
            <Shot src={imgTeardown} alt="The Tear down confirmation" />
          </li>
          <li>Stopping fru-lab itself (Ctrl+C for <code>make run</code>, <code>docker compose down</code> for the container) also stops the whole lab and removes its networks. Your profiles, core networks and settings are saved and come back next time.</li>
        </ul>
      ),
    },
  ],
}

export default en

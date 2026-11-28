import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import LoginPage from './page/login/LoginPage'
import DashboardPage from './page/dashboard/DashboardPage'
import SubscribersPage from './page/subscribers/SubscribersPage'
import SubscriberFormPage from './page/subscribers/SubscriberFormPage'
import SubscriberViewPage from './page/subscribers/SubscriberViewPage'
import LogsPage from './page/overview/LogsPage'
import EventsPage from './page/overview/EventsPage'
import ImagesPage from './page/images/ImagesPage'
import AddressesPage from './page/addresses/AddressesPage'
import GuidePage from './page/guide/GuidePage'
import CoreNetworkPage from './page/core/CoreNetworkPage'
import CoreNetworksPage from './page/core/CoreNetworksPage'
import ExternalCorePage from './page/core/ExternalCorePage'
import FreeRanPage from './page/ran/FreeRanPage'
import FreeUePage from './page/ue/FreeUePage'
import { LabProvider } from './lab/LabContext'
import { EventsProvider } from './lab/console/EventsContext'
import { RadioProvider } from './lab/twin/RadioContext'

// Signed in: one lab poller, one radio poller and one set of log streams
// for every view.
function SignedIn() {
  if (!localStorage.getItem('token')) return <Navigate to="/login" replace />
  return (
    <LabProvider>
      <RadioProvider>
        <EventsProvider>
          <Outlet />
        </EventsProvider>
      </RadioProvider>
    </LabProvider>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<SignedIn />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/core-network" element={<CoreNetworksPage />} />
        <Route path="/core-network/lab" element={<CoreNetworkPage />} />
        <Route path="/core-network/n/:id" element={<ExternalCorePage />} />
        <Route path="/core-network/lab/subscribers" element={<SubscribersPage />} />
        <Route path="/core-network/lab/subscribers/new" element={<SubscriberFormPage />} />
        <Route path="/core-network/lab/subscribers/:ueId/:plmnId/edit" element={<SubscriberFormPage />} />
        <Route path="/core-network/lab/subscribers/:ueId/:plmnId" element={<SubscriberViewPage />} />
        {/* a free5GC core network's Subscribers: the same pages on its webconsole */}
        <Route path="/core-network/n/:id/subscribers" element={<SubscribersPage />} />
        <Route path="/core-network/n/:id/subscribers/new" element={<SubscriberFormPage />} />
        <Route path="/core-network/n/:id/subscribers/:ueId/:plmnId/edit" element={<SubscriberFormPage />} />
        <Route path="/core-network/n/:id/subscribers/:ueId/:plmnId" element={<SubscriberViewPage />} />
        <Route path="/free-ran" element={<FreeRanPage />} />
        {/* profiles are edited on the free-ran / free-ue pages themselves */}
        <Route path="/free-ran/profiles" element={<Navigate to="/free-ran" replace />} />
        <Route path="/free-ue" element={<FreeUePage />} />
        <Route path="/free-ue/profiles" element={<Navigate to="/free-ue" replace />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/logs" element={<LogsPage />} />
        <Route path="/images" element={<ImagesPage />} />
        <Route path="/addresses" element={<AddressesPage />} />
        <Route path="/guide" element={<GuidePage />} />
      </Route>
      {/* Subscribers moved under Core Network */}
      <Route path="/subscribers/*" element={<Navigate to="/core-network/lab/subscribers" replace />} />
      <Route path="/core-network/subscribers/*" element={<Navigate to="/core-network/lab/subscribers" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

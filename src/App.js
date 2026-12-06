import { Suspense, lazy } from "react";
import ReactGA from "react-ga4";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./assets/scss/style.scss";
import HomePage from "./views/Home";
import Spinner from "./views/components/spinner/Fallback-spinner";

const IncidentListPage = lazy(() => import("./views/IncidentAdminList"));
const IncidentDetailPage = lazy(() => import("./views/IncidentDetail"));

ReactGA.initialize("UA-241702877-1");
ReactGA.send("pageview");

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/home" element={<HomePage />} />
          <Route path="/incidents/:id" element={<IncidentDetailPage />} />
          <Route path="/incident/:id" element={<IncidentDetailPage />} />
          <Route path="/admin" element={<IncidentListPage />} />
          <Route path="/admin/selfreport" element={<IncidentListPage />} />
          <Route path="/admin/news" element={<IncidentListPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}

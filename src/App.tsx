import "./App.css";
import { HashRouter, Route, Routes } from "react-router-dom";
import { Homepage } from "./Homepage";
import { Language } from "./siteContent";

function App() {
  const path =
    typeof window !== "undefined"
      ? window.location.pathname.split("/").filter(Boolean).pop()
      : "ru";
  const fallback: Language = path === "en" || path === "kz" ? path : "ru";
  return (
    <HashRouter>
      <Routes>
        <Route path="/ru" element={<Homepage language="ru" />} />
        <Route path="/kz" element={<Homepage language="kz" />} />
        <Route path="/en" element={<Homepage language="en" />} />
        <Route path="*" element={<Homepage language={fallback} />} />
      </Routes>
    </HashRouter>
  );
}
export default App;

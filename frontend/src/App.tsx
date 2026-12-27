import { useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import Scene from "./components/Scene";
import Landing from "./pages/Landing";
import Testing from "./pages/Testing";

export default function App() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const change = () => setHash(window.location.hash);
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const testing = hash === "#/uji";

  useEffect(() => {
    if (testing) window.scrollTo(0, 0);
    else if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, testing]);

  return (
    <>
      {!testing && <Scene />}
      {!testing && <Navbar />}
      {testing ? <Testing /> : <Landing />}
    </>
  );
}

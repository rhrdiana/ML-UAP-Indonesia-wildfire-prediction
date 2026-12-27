import { useState } from "react";

const NAV = [["tentang", "Tentang"], ["insight", "Insight"], ["fitur", "Fitur"], ["model", "Model"], ["/uji", "Prediksi"]];
export default function Navbar() {
  const [open, setOpen] = useState(false);
  return (
      <header className="nav">
        <a href="#top" className="brand">Pyro Wildfire Intelligence</a>
        <button className="burger" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
        <nav className={open ? "open" : ""}>
          {NAV.map(([id, label]) => <a key={id} href={`#${id}`} onClick={() => setOpen(false)}>{label}</a>)}
        </nav>
      </header>
  );
}

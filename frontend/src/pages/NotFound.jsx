import { Link } from "react-router-dom";
import { Button } from "../components/ui.jsx";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-5xl font-bold text-brand-700">404</p>
      <p className="text-slate-600">Сторінку не знайдено</p>
      <Link to="/"><Button variant="secondary">На головну</Button></Link>
    </div>
  );
}

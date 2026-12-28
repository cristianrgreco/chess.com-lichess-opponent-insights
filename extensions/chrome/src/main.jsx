import "@/polyfills.js";
import { mountOnLichess } from "@/lichess/mount.jsx";
import { mountOnChesscom } from "@/chesscom/mount.jsx";
import { stopAnalysis } from "@/postgame/request-card.js";

const MOUNTS = {
  "lichess.org": mountOnLichess,
  "www.chess.com": mountOnChesscom,
};

window.addEventListener("pagehide", stopAnalysis);

MOUNTS[document.location.hostname]?.();

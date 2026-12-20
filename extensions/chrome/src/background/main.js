import "./preferences.js";
import "./lichess-auth";
import { answerCardRequests } from "./postgame.js";

if (import.meta.env.MODE === "trial") answerCardRequests();

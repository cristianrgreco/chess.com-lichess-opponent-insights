import "@/polyfills.js";
import { letPagesReadKeptCards } from "@/postgame/kept-cards.js";
import { forgetSavedUsername } from "./forget-username.js";
import { answerSignInRequests } from "./lichess-auth.js";
import { answerCardRequests } from "./postgame.js";

forgetSavedUsername();
answerSignInRequests();
answerCardRequests();
letPagesReadKeptCards();

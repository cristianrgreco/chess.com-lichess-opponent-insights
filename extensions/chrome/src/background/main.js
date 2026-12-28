import "@/polyfills.js";
import { forgetSavedUsername } from "./forget-username.js";
import { answerSignInRequests } from "./lichess-auth.js";
import { answerCardRequests } from "./postgame.js";

forgetSavedUsername();
answerSignInRequests();
answerCardRequests();

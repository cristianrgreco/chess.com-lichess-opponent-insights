import { useReturnFocus } from "@/hooks/useReturnFocus.js";

export function PassingButton(props) {
  return <button ref={useReturnFocus("main")} type="button" {...props} />;
}

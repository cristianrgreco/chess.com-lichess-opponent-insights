import { useReturnFocus } from "@site/hooks/useReturnFocus.js";

export default function PassingButton(props) {
  return <button ref={useReturnFocus(".ca_panel")} type="button" {...props} />;
}

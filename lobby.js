// Keep the engine (including Three and its render loop) out of the selector.
const grid = document.querySelector("#levels");
let loading = false;
async function launch(event) {
  const button = event.target.closest("button");
  if (!button || loading) return;
  loading = true;
  grid.setAttribute("aria-busy", "true");
  const status = document.querySelector("#desc");
  status.textContent = "Loading " + button.textContent + "…";
  try {
    await import("./main.js");
    grid.removeEventListener("click", launch);
    button.click();
    status.textContent = "";
  } catch (error) {
    console.error(error);
    status.textContent = "Could not open level. Reload to try again.";
  } finally {
    loading = false;
    grid.removeAttribute("aria-busy");
  }
}
grid.addEventListener("click", launch);

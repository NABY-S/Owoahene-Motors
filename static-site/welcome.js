const form = document.querySelector("#password-form");
const status = document.querySelector("#status");
const submit = document.querySelector("#submit");
const params = new URLSearchParams(location.hash.slice(1));
const type = params.get("type");
const token = params.get("token");

history.replaceState(null, "", location.pathname);

try {
  const config = window.OWOAHENE_CONFIG;
  if (!config?.url || !config.publishableKey || !window.supabase) {
    throw new Error("Supabase configuration is missing.");
  }
  if (!["invite", "recovery"].includes(type) || !token) {
    throw new Error("A valid one-time link is required.");
  }

  const client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { storage: window.sessionStorage },
  });
  form.hidden = false;
  status.textContent = "";
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submit.disabled = true;
    status.textContent = "Verifying link...";
    let hasVerifiedSession = false;
    try {
      const verified = await client.auth.verifyOtp({ type, token_hash: token });
      if (verified.error) throw verified.error;
      hasVerifiedSession = true;
      const password = String(new FormData(form).get("password") ?? "");
      const updated = await client.auth.updateUser({ password });
      if (updated.error) throw updated.error;
      history.replaceState(null, "", location.pathname);
      location.replace("admin.html");
    } catch (error) {
      console.error("Could not accept staff password link:", error);
      if (hasVerifiedSession) {
        const signedOut = await client.auth.signOut({ scope: "local" });
        if (signedOut.error)
          console.error("Could not clear the one-time-link session:", signedOut.error);
      }
      status.textContent =
        "This link has expired or could not be used. Ask an administrator for a new one.";
      form.hidden = true;
    } finally {
      submit.disabled = false;
    }
  });
} catch (error) {
  console.error("Could not open staff password page:", error);
  status.textContent = "A valid one-time link and Supabase configuration are required.";
}

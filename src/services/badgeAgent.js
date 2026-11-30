// Vrai si le code scanné correspond au badge de l'agent connecté.
export function estBadgeAgent(agent, code) {
  const c = String(code || "").trim().toUpperCase();
  if (!agent || !c) return false;
  return [agent.codeBarre, agent.matricule, agent.login]
    .some((v) => v != null && String(v).trim().toUpperCase() === c);
}

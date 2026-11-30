import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GripVertical } from "lucide-react";
import "./DragDrop.css";

/* ═══════════════════════════════════════════════════════════════════════════
   Glisser-déposer léger, souris et tactile (Pointer Events).
   - Souris : on saisit l'élément n'importe où.
   - Tactile : on saisit la poignée ⋮⋮ (le reste de la carte garde le défilement),
     ou l'élément entier si poignee={false}.
   Un « fantôme » suit le pointeur en position fixe : il n'est donc pas coupé
   par les listes à défilement. Le dépôt appelle onDrop de la zone survolée.
   Hors d'un DragDropProvider, Draggable et DropZone se rendent sans effet.
   ═══════════════════════════════════════════════════════════════════════════ */

const Ctx = createContext(null);
const SEUIL = 6;

export function DragDropProvider({ children }) {
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const zones = useRef(new Map());
  const ghost = useRef(null);
  const pos = useRef({ x: 0, y: 0, dx: 0, dy: 0 });
  const overRef = useRef(null);
  const dragRef = useRef(null);

  const placer = () => {
    const g = ghost.current;
    if (g) g.style.transform = `translate(${pos.current.x - pos.current.dx}px, ${pos.current.y - pos.current.dy}px)`;
  };

  const zoneSous = (x, y, type) => {
    let el = document.elementFromPoint(x, y)?.closest("[data-dropzone]");
    while (el) {
      const z = zones.current.get(el.dataset.dropzone);
      if (z && z.accepts.includes(type) && !z.disabled) return el.dataset.dropzone;
      el = el.parentElement?.closest("[data-dropzone]");
    }
    return null;
  };

  const majOver = (id) => {
    if (overRef.current === id) return;
    overRef.current = id;
    setOver(id);
  };

  const api = useMemo(() => ({
    register: (id, zone) => { zones.current.set(id, zone); return () => zones.current.delete(id); },
    begin: (info, x, y, dx, dy) => {
      pos.current = { x, y, dx, dy };
      dragRef.current = info;
      setDrag(info);
    },
    move: (x, y) => {
      pos.current = { ...pos.current, x, y };
      placer();
      if (dragRef.current) majOver(zoneSous(x, y, dragRef.current.type));
    },
    end: (x, y, annule) => {
      const info = dragRef.current;
      const id = !annule && info ? zoneSous(x, y, info.type) : null;
      dragRef.current = null;
      setDrag(null);
      majOver(null);
      if (id) zones.current.get(id)?.onDrop?.(info.data, info.type);
    },
  }), []);

  const valeur = useMemo(() => ({ ...api, drag, over }), [api, drag, over]);

  return (
    <Ctx.Provider value={valeur}>
      {children}
      {drag && createPortal(
        <div
          className="dd-ghost"
          ref={(el) => { ghost.current = el; if (el) placer(); }}
          style={{ width: drag.largeur }}
          aria-hidden="true"
        >
          {drag.apercu}
        </div>,
        document.body,
      )}
    </Ctx.Provider>
  );
}

export function Draggable({ type, data, apercu, disabled, children, className = "", as: Tag = "div", poigneeLabel = "Glisser pour déplacer", poignee = true, ...rest }) {
  const dd = useContext(Ctx);
  const ref = useRef(null);
  const session = useRef(null);
  const ignorerClic = useRef(false);
  const actif = Boolean(dd) && !disabled;
  const enCours = actif && dd.drag?.source === ref;

  const nettoyer = useCallback(() => {
    const s = session.current;
    if (!s) return;
    window.removeEventListener("pointermove", s.move);
    window.removeEventListener("pointerup", s.up);
    window.removeEventListener("pointercancel", s.cancel);
    window.removeEventListener("keydown", s.key);
    session.current = null;
  }, []);

  useEffect(() => nettoyer, [nettoyer]);

  const demarrer = (e, depuisPoignee) => {
    if (!actif || e.button !== 0 || session.current) return;
    if (e.pointerType !== "mouse" && !depuisPoignee && poignee) return;
    if (depuisPoignee) e.stopPropagation();
    const s = { x0: e.clientX, y0: e.clientY, parti: false };
    s.move = (ev) => {
      if (!s.parti) {
        if (Math.hypot(ev.clientX - s.x0, ev.clientY - s.y0) < SEUIL) return;
        s.parti = true;
        const r = ref.current.getBoundingClientRect();
        const largeur = apercu ? undefined : r.width;
        const dx = apercu ? 18 : s.x0 - r.left;
        const dy = apercu ? 18 : s.y0 - r.top;
        dd.begin({ type, data, apercu: apercu || children, largeur, source: ref }, ev.clientX, ev.clientY, dx, dy);
        window.getSelection?.()?.removeAllRanges();
      }
      ev.preventDefault();
      dd.move(ev.clientX, ev.clientY);
    };
    s.up = (ev) => {
      if (s.parti) {
        ignorerClic.current = true;
        setTimeout(() => { ignorerClic.current = false; }, 0);
        dd.end(ev.clientX, ev.clientY, false);
      }
      nettoyer();
    };
    s.cancel = () => { if (s.parti) dd.end(0, 0, true); nettoyer(); };
    s.key = (ev) => { if (ev.key === "Escape") s.cancel(); };
    session.current = s;
    window.addEventListener("pointermove", s.move, { passive: false });
    window.addEventListener("pointerup", s.up);
    window.addEventListener("pointercancel", s.cancel);
    window.addEventListener("keydown", s.key);
  };

  if (!actif) return <Tag className={className} {...rest}>{children}</Tag>;

  return (
    <Tag
      ref={ref}
      className={`dd-item ${poignee ? "" : "dd-item--libre"} ${enCours ? "is-dragging" : ""} ${className}`.trim()}
      title={poignee ? undefined : poigneeLabel}
      onPointerDown={(e) => demarrer(e, false)}
      onClickCapture={(e) => { if (ignorerClic.current) { e.stopPropagation(); e.preventDefault(); } }}
      onDragStart={(e) => e.preventDefault()}
      {...rest}
    >
      {children}
      {poignee && <span
        className="dd-grip"
        role="presentation"
        title={poigneeLabel}
        onPointerDown={(e) => demarrer(e, true)}
      >
        <GripVertical size={16} />
      </span>}
    </Tag>
  );
}

export function DropZone({ id, accepts, onDrop, disabled, label, children, className = "", as: Tag = "div", ...rest }) {
  const dd = useContext(Ctx);
  const latest = useRef({ accepts, onDrop, disabled });
  useEffect(() => { latest.current = { accepts, onDrop, disabled }; });

  useEffect(() => {
    if (!dd) return undefined;
    return dd.register(id, {
      get accepts() { return latest.current.accepts; },
      get disabled() { return latest.current.disabled; },
      onDrop: (...args) => latest.current.onDrop?.(...args),
    });
  }, [dd, id]);

  const arme = Boolean(dd?.drag) && !disabled && accepts.includes(dd.drag.type);
  const survol = arme && dd.over === id;

  return (
    <Tag
      data-dropzone={id}
      className={`${className} ${arme ? "dd-armed" : ""} ${survol ? "dd-over" : ""}`.trim()}
      {...rest}
    >
      {children}
      {arme && label && <span className="dd-label" aria-hidden="true">{label}</span>}
    </Tag>
  );
}

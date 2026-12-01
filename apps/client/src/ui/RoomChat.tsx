import { useEffect, useRef, useState } from "react";

import { CHAT_INTERVAL_MS, CHAT_PHRASES } from "@vila/shared/net/protocol";

import { sendChat, useNet } from "../net/multiplayer";

export function RoomChat() {
  const enabled = useNet((state) => state.chatEnabled);
  const chat = useNet((state) => state.chat);
  const log = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [code, setCode] = useState(0);
  const [cooldown, setCooldown] = useState(false);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [chat]);

  if (!enabled) return null;
  return (
    <details className="room-chat" onToggle={() => {
      if (log.current) log.current.scrollTop = log.current.scrollHeight;
    }}>
      <summary className="btn btn--chip" aria-label="Chat da sala">Chat</summary>
      <div className="room-chat__panel">
        <div ref={log} className="room-chat__log" role="log" aria-label="Mensagens da sala">
          {chat.length === 0 && <p>Nenhuma mensagem nesta sala.</p>}
          {chat.map(({ key, own, code }) => (
            <p key={key}><strong>{own ? "Você" : "Visitante"}</strong> {CHAT_PHRASES[code]}</p>
          ))}
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (timer.current !== undefined || !sendChat(code)) return;
          setCooldown(true);
          timer.current = setTimeout(() => {
            timer.current = undefined;
            setCooldown(false);
          }, CHAT_INTERVAL_MS + 150);
        }}>
          <select aria-label="Mensagem pronta" value={code} onChange={(event) => setCode(Number(event.target.value))}>
            {CHAT_PHRASES.map((phrase, index) => <option key={phrase} value={index}>{phrase}</option>)}
          </select>
          <button className="btn btn--primary" type="submit" disabled={cooldown}>Enviar</button>
        </form>
      </div>
    </details>
  );
}

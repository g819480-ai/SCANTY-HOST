type CommunityLinksProps = {
  onNavigate?: () => void;
};

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M21.5 3.6 18.1 20c-.25 1.16-.9 1.45-1.83.9l-5.02-3.7-2.42 2.33c-.27.27-.5.5-1.03.5l.37-5.12 9.33-8.43c.4-.37-.09-.57-.62-.2L5.35 13.5.38 11.95c-1.08-.34-1.1-1.08.23-1.6L20.02 2.9c.9-.33 1.7.2 1.48.7Z" />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 2.25a9.73 9.73 0 0 0-8.39 14.65L2.2 21.8l5.05-1.33A9.75 9.75 0 1 0 12 2.25Zm0 17.7a7.92 7.92 0 0 1-4.03-1.1l-.29-.17-3 .79.8-2.92-.19-.3A7.94 7.94 0 1 1 12 19.95Zm4.35-5.96c-.24-.12-1.42-.7-1.64-.78-.22-.08-.38-.12-.55.12-.16.24-.63.78-.77.94-.14.16-.28.18-.52.06-.24-.12-1-.37-1.9-1.18-.7-.62-1.18-1.39-1.32-1.63-.14-.24-.01-.37.1-.49.1-.1.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.55-1.32-.75-1.8-.2-.47-.4-.4-.55-.4h-.47c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.6 4.12 3.64.58.25 1.03.4 1.38.51.58.18 1.1.15 1.52.09.47-.07 1.42-.58 1.62-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28Z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 2.2a9.8 9.8 0 0 0-3.1 19.1c.49.09.67-.21.67-.47v-1.67c-2.73.59-3.3-1.16-3.3-1.16-.45-1.13-1.1-1.43-1.1-1.43-.9-.61.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.89 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.64-1.33-2.18-.25-4.47-1.09-4.47-4.85 0-1.07.38-1.94 1.02-2.63-.1-.25-.44-1.25.1-2.6 0 0 .84-.27 2.7 1.01A9.39 9.39 0 0 1 12 7.1c.85 0 1.7.11 2.5.33 1.86-1.28 2.7-1.01 2.7-1.01.54 1.35.2 2.35.1 2.6.64.69 1.02 1.56 1.02 2.63 0 3.77-2.3 4.6-4.48 4.84.36.31.68.92.68 1.85v2.5c0 .26.18.57.68.47A9.8 9.8 0 0 0 12 2.2Z" />
    </svg>
  );
}

export default function CommunityLinks({ onNavigate }: CommunityLinksProps) {
  return (
    <div className="community-nav-section">
      <div className="community-nav-label">COMMUNITY &amp; RESOURCES</div>

      <a
        href="https://t.me/priscywan1"
        target="_blank"
        rel="noopener noreferrer"
        onClick={onNavigate}
      >
        <span className="community-nav-icon"><TelegramIcon /></span>
        Telegram Group
      </a>

      <a
        href="https://whatsapp.com/channel/0029VbE301QAojYugwMnVx0C"
        target="_blank"
        rel="noopener noreferrer"
        onClick={onNavigate}
      >
        <span className="community-nav-icon"><WhatsAppIcon /></span>
        WhatsApp Channel
      </a>

      <a
        href="https://github.com/g819480-ai/SCANTY-HOST"
        target="_blank"
        rel="noopener noreferrer"
        onClick={onNavigate}
      >
        <span className="community-nav-icon"><GitHubIcon /></span>
        GitHub Repository
      </a>
    </div>
  );
}

const message = "Hello CeylonGo! I need an airport transfer. Please help me with my booking.";
const encodedMessage = encodeURIComponent(message);

const contacts = [
  { number: "0751859477", international: "94751859477", display: "+94 75 185 9477" },
  { number: "0769670732", international: "94769670732", display: "+94 76 967 0732" },
];

type WhatsAppContactVariant = "header" | "floating" | "booking";

const labels: Record<WhatsAppContactVariant, string> = {
  header: "WhatsApp Contact",
  floating: "WhatsApp",
  booking: "Need Help? Contact WhatsApp",
};

export function WhatsAppContact({ variant }: { variant: WhatsAppContactVariant }) {
  return (
    <details className={`whatsapp-contact whatsapp-contact--${variant}`}>
      <summary className="whatsapp-contact-trigger">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20.5 3.5A11.8 11.8 0 0 0 2 17.7L.5 23.5l6-1.6A11.8 11.8 0 0 0 20.5 3.5ZM12 21a9.7 9.7 0 0 1-4.9-1.3l-.4-.2-3.6 1 1-3.5-.2-.4A9.8 9.8 0 1 1 12 21Zm5.4-7.3c-.3-.2-1.7-.9-2-.9s-.5-.2-.7.2-.8.9-1 1.1-.4.2-.7 0a8 8 0 0 1-2.4-1.5 9 9 0 0 1-1.7-2.1c-.2-.3 0-.5.2-.7l.5-.6.2-.5c0-.2 0-.4-.1-.6s-.7-1.7-1-2.3c-.2-.5-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.7s1.2 3.1 1.4 3.4c.2.2 2.3 3.5 5.5 4.9.8.4 1.4.6 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.3.2-1.4-.1-.3-.3-.4-.6-.5Z" />
        </svg>
        <span>{labels[variant]}</span>
      </summary>
      <div className="whatsapp-contact-options" aria-label="Choose a WhatsApp contact number">
        {contacts.map((contact) => (
          <a
            key={contact.number}
            href={`https://wa.me/${contact.international}?text=${encodedMessage}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>Chat with us</span>
            <strong>{contact.display}</strong>
          </a>
        ))}
      </div>
    </details>
  );
}

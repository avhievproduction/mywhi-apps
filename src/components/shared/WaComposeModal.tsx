import React, { useEffect, useState } from 'react';
import { ExternalLink, MessageCircle } from 'lucide-react';
import {
  buildWhatsAppUrl,
  isValidWaNumber,
} from '@/utils/whatsapp.helper';
import { Button } from './Button';
import { CopyButton } from './Feedback';
import { Input, Textarea } from './FormControls';
import { Modal } from './Modal';

export interface WaComposeModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  initialWa: string;
  initialMessage: string;
}

export const WaComposeModal: React.FC<WaComposeModalProps> = ({
  open,
  onClose,
  title = 'Kirim Pesan WhatsApp',
  initialWa,
  initialMessage,
}) => {
  const [noWa, setNoWa] = useState(initialWa);
  const [message, setMessage] = useState(initialMessage);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNoWa(initialWa);
      setMessage(initialMessage);
      setError(null);
    }
  }, [open, initialWa, initialMessage]);

  const validWa = isValidWaNumber(noWa);

  const handleSend = () => {
    setError(null);
    try {
      const url = buildWhatsAppUrl(noWa, message);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Nomor WhatsApp tidak valid.'
      );
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle="Pesan menggunakan UTF-8 bersih dan dapat disunting sebelum dikirim"
      size="md"
      footer={
        <>
          <CopyButton text={message} label="Salin Teks" />
          <Button variant="ghost" size="sm" onClick={onClose}>
            Tutup
          </Button>
          <Button
            size="sm"
            disabled={!validWa || !message.trim()}
            leftIcon={<ExternalLink className="h-4 w-4" />}
            onClick={handleSend}
          >
            Kirim via WhatsApp
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input
          label="Nomor WhatsApp Tujuan"
          requiredMark
          value={noWa}
          onChange={(e) => setNoWa(e.target.value)}
          placeholder="0812... atau 62812..."
          validationState={
            noWa.length === 0 ? 'neutral' : validWa ? 'valid' : 'invalid'
          }
          validationMessage={
            noWa.length === 0
              ? undefined
              : validWa
                ? 'Nomor WhatsApp valid (otomatis dinormalisasi ke 628...)'
                : 'Nomor WA minimal 10 digit angka'
          }
        />

        <Textarea
          label="Draf Pesan WhatsApp"
          rows={9}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          helperText="Karakter bersih UTF-8 tanpa tag [B] atau karakter rusak."
        />

        {error && (
          <div className="flex items-center gap-2 text-xs font-semibold text-critical">
            <MessageCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </Modal>
  );
};

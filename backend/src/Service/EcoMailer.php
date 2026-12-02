<?php

namespace App\Service;

use App\Entity\Order;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Email;

/**
 * Centralized HTML email sender for EcoRescue lifecycle events.
 */
final class EcoMailer
{
    public function __construct(
        private readonly MailerInterface $mailer,
    ) {
    }

    public function sendWelcomeEmail(string $to, string $firstName): void
    {
        $body = sprintf(
            '<p>Bună ziua, <strong>%s</strong>,</p>'
            . '<p>Contul tău EcoRescue a fost creat cu succes! Bine ai venit în comunitatea noastră.</p>'
            . '<div style="background:#ecfdf5;border-left:4px solid #10b981;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">'
            . 'Descoperă pachetele surpriză disponibile în orașul tău și ajută la reducerea risipei alimentare!'
            . '</div>',
            htmlspecialchars($firstName, ENT_QUOTES, 'UTF-8')
        );

        $this->sendHtml($to, 'Bun venit pe EcoRescue!', $body);
    }

    public function sendOrderCreatedConsumerEmail(string $to, string $firstName, Order $order, string $limitTime): void
    {
        $package = $order->getPackage();
        $business = $package?->getBusiness();

        $body = sprintf(
            '<p>Bună ziua, <strong>%s</strong>,</p>'
            . '<p>Rezervarea ta pe EcoRescue a fost confirmată!</p>'
            . '<table style="width:100%%;border-collapse:collapse;margin:16px 0;">'
            . '<tr><td style="padding:8px 0;color:#6b7280;width:40%%;">ID Comandă:</td><td style="padding:8px 0;font-weight:bold;">#%d</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Pachet:</td><td style="padding:8px 0;font-weight:bold;">%s</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Preț:</td><td style="padding:8px 0;font-weight:bold;">%s lei</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Magazin:</td><td style="padding:8px 0;">%s</td></tr>'
            . '</table>'
            . '<p style="background:#fef3c7;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">'
            . 'Te rugăm să ridici pachetul până la ora <strong>%s</strong>!'
            . '</p>',
            htmlspecialchars($firstName, ENT_QUOTES, 'UTF-8'),
            $order->getId(),
            htmlspecialchars($package?->getName() ?? 'Pachet', ENT_QUOTES, 'UTF-8'),
            number_format((float) ($package?->getPrice() ?? 0), 2, '.', ','),
            htmlspecialchars($business?->getName() ?? 'Magazin', ENT_QUOTES, 'UTF-8'),
            htmlspecialchars($limitTime, ENT_QUOTES, 'UTF-8')
        );

        $this->sendHtml($to, 'EcoRescue — Rezervare confirmată!', $body);
    }

    public function sendOrderCreatedBusinessEmail(string $to, string $businessName, string $consumerName, Order $order, string $limitTime): void
    {
        $package = $order->getPackage();

        $body = sprintf(
            '<p>Bună ziua, <strong>%s</strong>,</p>'
            . '<p>Ați primit o rezervare nouă pentru unul dintre pachetele dvs.!</p>'
            . '<table style="width:100%%;border-collapse:collapse;margin:16px 0;">'
            . '<tr><td style="padding:8px 0;color:#6b7280;width:40%%;">ID Comandă:</td><td style="padding:8px 0;font-weight:bold;">#%d</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Pachet:</td><td style="padding:8px 0;font-weight:bold;">%s</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Preț:</td><td style="padding:8px 0;font-weight:bold;">%s lei</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Client:</td><td style="padding:8px 0;">%s</td></tr>'
            . '</table>'
            . '<p style="background:#fef3c7;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">'
            . 'Clientul are la dispoziție până la ora <strong>%s</strong> pentru a ridica pachetul.'
            . '</p>',
            htmlspecialchars($businessName, ENT_QUOTES, 'UTF-8'),
            $order->getId(),
            htmlspecialchars($package?->getName() ?? 'Pachet', ENT_QUOTES, 'UTF-8'),
            number_format((float) ($package?->getPrice() ?? 0), 2, '.', ','),
            htmlspecialchars($consumerName, ENT_QUOTES, 'UTF-8'),
            htmlspecialchars($limitTime, ENT_QUOTES, 'UTF-8')
        );

        $this->sendHtml($to, 'EcoRescue — Rezervare nouă primită', $body);
    }

    public function sendOrderCancelledEmail(
        string $to,
        string $recipientName,
        int $orderId,
        string $packageName,
        string $storeName,
        bool $isBusinessRecipient
    ): void {
        $extraNote = $isBusinessRecipient
            ? 'Pachetul a redevenit disponibil în platformă (dacă nu a expirat).'
            : 'Poți explora oricând alte pachete disponibile în platformă.';

        $body = sprintf(
            '<p>Bună ziua, <strong>%s</strong>,</p>'
            . '<p>Rezervarea <strong>#%d</strong> pentru pachetul <strong>%s</strong> (%s) a fost anulată.</p>'
            . '<div style="background:#fef2f2;border-left:4px solid #ef4444;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">%s</div>',
            htmlspecialchars($recipientName, ENT_QUOTES, 'UTF-8'),
            $orderId,
            htmlspecialchars($packageName, ENT_QUOTES, 'UTF-8'),
            htmlspecialchars($storeName, ENT_QUOTES, 'UTF-8'),
            $extraNote
        );

        $subject = $isBusinessRecipient
            ? 'EcoRescue — Comandă anulată'
            : 'EcoRescue — Rezervare anulată';

        $this->sendHtml($to, $subject, $body);
    }

    public function sendOrderFulfilledEmail(string $to, string $firstName, Order $order): void
    {
        $package = $order->getPackage();

        $body = sprintf(
            '<p>Bună ziua, <strong>%s</strong>,</p>'
            . '<p>Comanda ta a fost finalizată cu succes. Mulțumim că ai ridicat pachetul și ai contribuit la reducerea risipei alimentare!</p>'
            . '<table style="width:100%%;border-collapse:collapse;margin:16px 0;">'
            . '<tr><td style="padding:8px 0;color:#6b7280;width:40%%;">ID Comandă:</td><td style="padding:8px 0;font-weight:bold;">#%d</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Pachet:</td><td style="padding:8px 0;font-weight:bold;">%s</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Preț plătit:</td><td style="padding:8px 0;font-weight:bold;">%s lei</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Magazin:</td><td style="padding:8px 0;">%s</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Finalizat la:</td><td style="padding:8px 0;">%s</td></tr>'
            . '</table>'
            . '<div style="background:#ecfdf5;border-left:4px solid #10b981;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">'
            . 'Fiecare pachet salvat înseamnă mai puțin CO₂ și mai puțină mâncare aruncată. Continuă să faci diferența!'
            . '</div>',
            htmlspecialchars($firstName, ENT_QUOTES, 'UTF-8'),
            $order->getId(),
            htmlspecialchars($package?->getName() ?? 'Pachet', ENT_QUOTES, 'UTF-8'),
            number_format((float) ($package?->getPrice() ?? 0), 2, '.', ','),
            htmlspecialchars($package?->getBusiness()?->getName() ?? 'Magazin', ENT_QUOTES, 'UTF-8'),
            $order->getFulfilledAt()?->format('d.m.Y H:i') ?? ''
        );

        $this->sendHtml($to, 'EcoRescue — Comandă finalizată cu succes!', $body);
    }

    private function sendHtml(string $to, string $subject, string $bodyHtml): void
    {
        $html = sprintf(
            '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f9fafb;border-radius:10px;">'
            . '<h2 style="color:#065f46;margin-bottom:4px;">EcoRescue</h2>'
            . '<p style="color:#6b7280;margin-top:0;font-size:13px;">Platformă de reducere a risipei alimentare</p>'
            . '<hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0;">'
            . '%s'
            . '<hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0;">'
            . '<p style="font-size:12px;color:#9ca3af;">EcoRescue — Împreună reducem risipa alimentară.</p>'
            . '</div>',
            $bodyHtml
        );

        $email = (new Email())
            ->to($to)
            ->subject($subject)
            ->html($html);

        try {
            $this->mailer->send($email);
        } catch (\Throwable) {
            // Never fail an API request if SMTP delivery fails
        }
    }
}


<?php

namespace App\Service;

use App\Message\ReservationEventMessage;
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
            '<p>Hello <strong>%s</strong>,</p>'
            . '<p>Your EcoRescue account has been created! Welcome to our community.</p>'
            . '<div style="background:#ecfdf5;border-left:4px solid #10b981;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">'
            . 'Discover the surprise packages available in your city and help reduce food waste!'
            . '</div>',
            htmlspecialchars($firstName, ENT_QUOTES, 'UTF-8')
        );

        $this->sendHtml($to, 'Welcome to EcoRescue!', $body);
    }

    public function sendOrderCreatedConsumerEmail(string $to, ReservationEventMessage $event): void
    {
        $body = sprintf(
            '<p>Hello <strong>%s</strong>,</p>'
            . '<p>Your EcoRescue reservation has been confirmed!</p>'
            . '<table style="width:100%%;border-collapse:collapse;margin:16px 0;">'
            . '<tr><td style="padding:8px 0;color:#6b7280;width:40%%;">Order ID:</td><td style="padding:8px 0;font-weight:bold;">#%d</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Package:</td><td style="padding:8px 0;font-weight:bold;">%s</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Price:</td><td style="padding:8px 0;font-weight:bold;">%s lei</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Store:</td><td style="padding:8px 0;">%s</td></tr>'
            . '</table>'
            . '<p style="background:#fef3c7;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">'
            . 'Please pick up the package by <strong>%s</strong>!'
            . '</p>',
            htmlspecialchars($event->customerFirstName, ENT_QUOTES, 'UTF-8'),
            $event->orderId,
            htmlspecialchars($event->packageName, ENT_QUOTES, 'UTF-8'),
            number_format($event->price, 2, '.', ','),
            htmlspecialchars($event->businessName, ENT_QUOTES, 'UTF-8'),
            htmlspecialchars($event->pickupDeadline, ENT_QUOTES, 'UTF-8')
        );

        $this->sendHtml($to, 'EcoRescue — Reservation confirmed!', $body);
    }

    public function sendOrderCreatedBusinessEmail(string $to, ReservationEventMessage $event): void
    {
        $body = sprintf(
            '<p>Hello <strong>%s</strong>,</p>'
            . '<p>You have received a new reservation for one of your packages!</p>'
            . '<table style="width:100%%;border-collapse:collapse;margin:16px 0;">'
            . '<tr><td style="padding:8px 0;color:#6b7280;width:40%%;">Order ID:</td><td style="padding:8px 0;font-weight:bold;">#%d</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Package:</td><td style="padding:8px 0;font-weight:bold;">%s</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Price:</td><td style="padding:8px 0;font-weight:bold;">%s lei</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Customer:</td><td style="padding:8px 0;">%s</td></tr>'
            . '</table>'
            . '<p style="background:#fef3c7;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">'
            . 'The customer has until <strong>%s</strong> to pick up the package.'
            . '</p>',
            htmlspecialchars($event->businessName, ENT_QUOTES, 'UTF-8'),
            $event->orderId,
            htmlspecialchars($event->packageName, ENT_QUOTES, 'UTF-8'),
            number_format($event->price, 2, '.', ','),
            htmlspecialchars($event->customerFullName, ENT_QUOTES, 'UTF-8'),
            htmlspecialchars($event->pickupDeadline, ENT_QUOTES, 'UTF-8')
        );

        $this->sendHtml($to, 'EcoRescue — New reservation received', $body);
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
            ? 'The package is available on the platform again (unless it has expired).'
            : 'You can browse other available packages on the platform at any time.';

        $body = sprintf(
            '<p>Hello <strong>%s</strong>,</p>'
            . '<p>Reservation <strong>#%d</strong> for the package <strong>%s</strong> (%s) has been cancelled.</p>'
            . '<div style="background:#fef2f2;border-left:4px solid #ef4444;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">%s</div>',
            htmlspecialchars($recipientName, ENT_QUOTES, 'UTF-8'),
            $orderId,
            htmlspecialchars($packageName, ENT_QUOTES, 'UTF-8'),
            htmlspecialchars($storeName, ENT_QUOTES, 'UTF-8'),
            $extraNote
        );

        $subject = $isBusinessRecipient
            ? 'EcoRescue — Order cancelled'
            : 'EcoRescue — Reservation cancelled';

        $this->sendHtml($to, $subject, $body);
    }

    public function sendOrderFulfilledEmail(string $to, ReservationEventMessage $event): void
    {
        $body = sprintf(
            '<p>Hello <strong>%s</strong>,</p>'
            . '<p>Your order has been completed. Thank you for picking up the package and helping reduce food waste!</p>'
            . '<table style="width:100%%;border-collapse:collapse;margin:16px 0;">'
            . '<tr><td style="padding:8px 0;color:#6b7280;width:40%%;">Order ID:</td><td style="padding:8px 0;font-weight:bold;">#%d</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Package:</td><td style="padding:8px 0;font-weight:bold;">%s</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Price paid:</td><td style="padding:8px 0;font-weight:bold;">%s lei</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Store:</td><td style="padding:8px 0;">%s</td></tr>'
            . '<tr><td style="padding:8px 0;color:#6b7280;">Picked up at:</td><td style="padding:8px 0;">%s</td></tr>'
            . '</table>'
            . '<div style="background:#ecfdf5;border-left:4px solid #10b981;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">'
            . 'Every rescued package means less CO₂ and less food thrown away. Keep making a difference!'
            . '</div>',
            htmlspecialchars($event->customerFirstName, ENT_QUOTES, 'UTF-8'),
            $event->orderId,
            htmlspecialchars($event->packageName, ENT_QUOTES, 'UTF-8'),
            number_format($event->price, 2, '.', ','),
            htmlspecialchars($event->businessName, ENT_QUOTES, 'UTF-8'),
            htmlspecialchars($event->fulfilledAt ?? '', ENT_QUOTES, 'UTF-8')
        );

        $this->sendHtml($to, 'EcoRescue — Order completed!', $body);
    }

    public function sendBusinessDeletionScheduledEmail(string $to, string $businessName): void
    {
        $body = sprintf(
            '<p>Hello <strong>%1$s</strong>,</p>'
            . '<p>An administrator has removed <strong>%1$s</strong> from EcoRescue. The business and this account will be deleted '
            . '<strong>tonight at 00:00</strong>.</p>'
            . '<div style="background:#fffbeb;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:0 8px 8px 0;margin:16px 0;">'
            . 'Until then customers can still pick up their reservations, but no new packages or reservations are possible. '
            . 'Reservations that are not picked up by midnight will be cancelled and the customers notified.</div>'
            . '<p style="font-size:13px;color:#6b7280;">If you think this is a mistake, please contact the EcoRescue team before midnight.</p>',
            htmlspecialchars($businessName, ENT_QUOTES, 'UTF-8')
        );

        $this->sendHtml($to, 'EcoRescue — Your business will be removed tonight', $body);
    }

    public function sendPasswordResetEmail(string $to, string $resetLink): void
    {
        $body = sprintf(
            '<p>Hello,</p>'
            . '<p>We received a request to reset the password of your EcoRescue account.</p>'
            . '<p style="margin:24px 0;"><a href="%1$s" style="background:#10b981;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;">Choose a new password</a></p>'
            . '<p style="font-size:13px;color:#6b7280;">Or copy this link into your browser:<br><a href="%1$s">%1$s</a></p>'
            . '<p style="font-size:13px;color:#6b7280;">The link is valid for 1 hour and can be used once. '
            . 'If you did not ask for a new password, you can ignore this email: your password stays the same.</p>',
            htmlspecialchars($resetLink, ENT_QUOTES, 'UTF-8')
        );

        $this->sendHtml($to, 'EcoRescue — Reset your password', $body);
    }

    private function sendHtml(string $to, string $subject, string $bodyHtml): void
    {
        $html = sprintf(
            '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f9fafb;border-radius:10px;">'
            . '<h2 style="color:#065f46;margin-bottom:4px;">EcoRescue</h2>'
            . '<p style="color:#6b7280;margin-top:0;font-size:13px;">Food waste reduction platform</p>'
            . '<hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0;">'
            . '%s'
            . '<hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0;">'
            . '<p style="font-size:12px;color:#9ca3af;">EcoRescue — Reducing food waste together.</p>'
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


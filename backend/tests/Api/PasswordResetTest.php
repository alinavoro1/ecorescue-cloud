<?php

namespace App\Tests\Api;

use App\Entity\PasswordResetToken;
use Symfony\Component\Mime\Email;

final class PasswordResetTest extends ApiTestCase
{
    private function registerAccount(): array
    {
        $email = 'reset.' . bin2hex(random_bytes(4)) . '@example.com';
        [, $data] = $this->api('POST', '/api/auth/register', null, [
            'email' => $email, 'password' => 'secret12', 'firstName' => 'Ana', 'lastName' => 'Test', 'phoneNumber' => '0712345678',
        ]);

        return [$email, $data['token']];
    }

    /**
     * Asks for a reset link and returns the token from the email that was sent.
     */
    private function requestResetToken(string $email): string
    {
        [$status] = $this->api('POST', '/api/auth/forgot-password', null, ['email' => $email]);
        $this->assertSame(200, $status);

        $this->assertEmailCount(1);
        /** @var Email $message */
        $message = $this->getMailerMessage();
        $this->assertSame($email, $message->getTo()[0]->getAddress());
        $this->assertSame(1, preg_match('#/reset-password\?token=([a-f0-9]{64})#', (string) $message->getHtmlBody(), $match));

        return $match[1];
    }

    public function testTheLinkFromTheEmailSetsANewPassword(): void
    {
        [$email, $oldSession] = $this->registerAccount();
        $token = $this->requestResetToken($email);

        [$status] = $this->api('POST', '/api/auth/reset-password', null, ['token' => $token, 'password' => '123']);
        $this->assertSame(400, $status, 'The usual password rules apply');

        [$status] = $this->api('POST', '/api/auth/reset-password', null, ['token' => $token, 'password' => 'brandNew99']);
        $this->assertSame(200, $status);

        $this->assertSame(401, $this->api('GET', '/api/auth/me', $oldSession)[0], 'Old sessions are logged out');
        $this->assertSame(401, $this->api('POST', '/api/auth/login', null, ['email' => $email, 'password' => 'secret12'])[0]);
        $this->assertNotEmpty($this->login($email, 'brandNew99'));

        [$status] = $this->api('POST', '/api/auth/reset-password', null, ['token' => $token, 'password' => 'another99']);
        $this->assertSame(400, $status, 'A link works only once');
    }

    public function testUnknownEmailsGetTheSameAnswerAndNoEmail(): void
    {
        [$status, $data] = $this->api('POST', '/api/auth/forgot-password', null, ['email' => 'nobody.' . bin2hex(random_bytes(4)) . '@example.com']);
        $this->assertSame(200, $status);
        $this->assertStringContainsString('If an account exists', $data['message']);
        $this->assertEmailCount(0);

        $this->assertSame(400, $this->api('POST', '/api/auth/forgot-password', null, ['email' => 'not-an-email'])[0]);
    }

    public function testOnlyTheNewestLinkWorksAndLinksExpire(): void
    {
        [$email] = $this->registerAccount();
        $first = $this->requestResetToken($email);
        $second = $this->requestResetToken($email);

        $this->assertSame(400, $this->api('POST', '/api/auth/reset-password', null, ['token' => $first, 'password' => 'brandNew99'])[0]);

        // Make the newest link one hour and one minute old
        $em = $this->entityManager();
        $resetToken = $em->getRepository(PasswordResetToken::class)->findOneBy(['tokenHash' => PasswordResetToken::hash($second)]);
        (new \ReflectionProperty(PasswordResetToken::class, 'expiresAt'))->setValue($resetToken, new \DateTimeImmutable('-1 minute'));
        $em->flush();

        [$status, $data] = $this->api('POST', '/api/auth/reset-password', null, ['token' => $second, 'password' => 'brandNew99']);
        $this->assertSame(400, $status);
        $this->assertStringContainsString('invalid or has expired', $data['error']);
    }

    public function testResetEmailsAreLimited(): void
    {
        [$email] = $this->registerAccount();
        for ($i = 0; $i < 3; $i++) {
            $this->assertSame(200, $this->api('POST', '/api/auth/forgot-password', null, ['email' => $email])[0]);
        }
        $this->assertSame(429, $this->api('POST', '/api/auth/forgot-password', null, ['email' => $email])[0]);
    }
}

<?php

namespace App\Tests\Api;

final class AuthTest extends ApiTestCase
{
    public function testRegisterValidatesInput(): void
    {
        [$status] = $this->api('POST', '/api/auth/register', null, [
            'email' => 'not-an-email', 'password' => 'secret12', 'firstName' => 'Ana', 'lastName' => 'Test', 'phoneNumber' => '0712345678',
        ]);
        $this->assertSame(400, $status);

        [$status] = $this->api('POST', '/api/auth/register', null, [
            'email' => 'short@example.com', 'password' => '123', 'firstName' => 'Ana', 'lastName' => 'Test', 'phoneNumber' => '0712345678',
        ]);
        $this->assertSame(400, $status);

        [$status] = $this->api('POST', '/api/auth/register', null, [
            'email' => 'phone@example.com', 'password' => 'secret12', 'firstName' => 'Ana', 'lastName' => 'Test', 'phoneNumber' => '12',
        ]);
        $this->assertSame(400, $status);
    }

    public function testRegisterCreatesACustomerAndLogsIn(): void
    {
        [$status, $data] = $this->api('POST', '/api/auth/register', null, [
            'email' => 'new.customer@example.com', 'password' => 'secret12', 'firstName' => 'Ana', 'lastName' => 'Test', 'phoneNumber' => '0712345678',
        ]);
        $this->assertSame(201, $status);
        $this->assertNotEmpty($data['token']);
        $this->assertContains('ROLE_CONSUMER', $data['user']['roles']);

        [$status] = $this->api('GET', '/api/auth/me', $data['token']);
        $this->assertSame(200, $status);

        [$status] = $this->api('POST', '/api/auth/register', null, [
            'email' => 'new.customer@example.com', 'password' => 'secret12', 'firstName' => 'Ana', 'lastName' => 'Test', 'phoneNumber' => '0712345678',
        ]);
        $this->assertSame(409, $status, 'The same email cannot be registered twice');
    }

    public function testWrongPasswordIsRejected(): void
    {
        [$status] = $this->api('POST', '/api/auth/login', null, ['email' => 'consumer@example.com', 'password' => 'wrong']);
        $this->assertSame(401, $status);
    }

    public function testEachDeviceHasItsOwnSession(): void
    {
        $laptop = $this->login('consumer@example.com');
        $phone = $this->login('consumer@example.com');
        $this->assertNotSame($laptop, $phone);

        [$status] = $this->api('POST', '/api/auth/logout', $laptop);
        $this->assertSame(200, $status);

        [$status] = $this->api('GET', '/api/auth/me', $laptop);
        $this->assertSame(401, $status, 'The logged-out session must stop working');

        [$status] = $this->api('GET', '/api/auth/me', $phone);
        $this->assertSame(200, $status, 'Other sessions stay logged in');
    }

    public function testChangingThePasswordEndsTheOtherSessions(): void
    {
        $current = $this->login('business@example.com');
        $other = $this->login('business@example.com');

        [$status] = $this->api('PUT', '/api/auth/profile', $current, ['currentPassword' => self::PASSWORD, 'newPassword' => 'changed123']);
        $this->assertSame(200, $status);

        $this->assertSame(401, $this->api('GET', '/api/auth/me', $other)[0]);
        $this->assertSame(200, $this->api('GET', '/api/auth/me', $current)[0]);

        // Put the demo password back
        $this->api('PUT', '/api/auth/profile', $current, ['currentPassword' => 'changed123', 'newPassword' => self::PASSWORD]);
    }

    public function testInvalidTokenIsRejected(): void
    {
        $this->assertSame(401, $this->api('GET', '/api/auth/me', 'not-a-real-token')[0]);
        $this->assertSame(401, $this->api('GET', '/api/orders')[0], 'Orders need a login');
    }

    public function testRepeatedWrongPasswordsBlockTheLoginForAWhile(): void
    {
        $email = 'throttle.' . bin2hex(random_bytes(4)) . '@example.com';
        $this->api('POST', '/api/auth/register', null, [
            'email' => $email, 'password' => 'secret12', 'firstName' => 'Ana', 'lastName' => 'Test', 'phoneNumber' => '0712345678',
        ]);

        // A successful login clears earlier mistakes
        for ($i = 0; $i < 4; $i++) {
            $this->api('POST', '/api/auth/login', null, ['email' => $email, 'password' => 'wrong']);
        }
        $this->assertSame(200, $this->api('POST', '/api/auth/login', null, ['email' => $email, 'password' => 'secret12'])[0]);

        for ($i = 0; $i < 5; $i++) {
            $this->assertSame(401, $this->api('POST', '/api/auth/login', null, ['email' => $email, 'password' => 'wrong'])[0]);
        }

        // Blocked now, even with the right password
        [$status, $data] = $this->api('POST', '/api/auth/login', null, ['email' => $email, 'password' => 'secret12']);
        $this->assertSame(429, $status);
        $this->assertStringContainsString('Too many failed login attempts', $data['error']);
        $this->assertNotNull($this->client->getResponse()->headers->get('Retry-After'));

        // Other accounts are not affected
        $this->assertNotEmpty($this->login('business@example.com'));
    }
}

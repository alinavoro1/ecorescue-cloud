<?php

namespace App\Tests\Api;

use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\Console\Output\BufferedOutput;

/**
 * Base class for API tests.
 *
 * Uses the test database (DATABASE_URL + "_test" suffix, see config/packages/doctrine.yaml):
 * it is created and migrated if needed, and the demo fixtures are reloaded once per test class.
 * Messages are processed synchronously and no e-mails are sent (see .env.test).
 */
abstract class ApiTestCase extends WebTestCase
{
    protected const PASSWORD = 'password123';

    private static array $preparedClasses = [];

    protected KernelBrowser $client;

    protected function setUp(): void
    {
        parent::setUp();
        $this->client = static::createClient();

        if (!isset(self::$preparedClasses[static::class])) {
            $this->runCommand(['command' => 'doctrine:database:create', '--if-not-exists' => true]);
            $this->runCommand(['command' => 'doctrine:migrations:migrate', '--no-interaction' => true, '--allow-no-migration' => true]);
            // DDL in migrations commits implicitly on MySQL; start the fixtures on a fresh connection
            static::getContainer()->get('doctrine.dbal.default_connection')->close();
            $this->runCommand(['command' => 'doctrine:fixtures:load', '--no-interaction' => true]);
            // The demo stores have real opening hours; make them non-stop so the tests do not depend on the time
            // they run at (the opening hours tests set their own hours)
            static::getContainer()->get('doctrine.dbal.default_connection')
                ->executeStatement('UPDATE business SET opening_hours = ?', [json_encode(self::nonStopHours())]);
            self::$preparedClasses[static::class] = true;
        }

        // Login attempt counters must not leak from one test (or test run) into another
        static::getContainer()->get('cache.rate_limiter')->clear();
    }

    private function runCommand(array $input): void
    {
        $application = new Application(static::$kernel);
        $application->setAutoExit(false);
        $output = new BufferedOutput();
        $code = $application->run(new ArrayInput($input + ['--quiet' => true]), $output);
        if ($code !== 0) {
            throw new \RuntimeException(sprintf('Command "%s" failed: %s', $input['command'], $output->fetch()));
        }
    }

    /**
     * Sends a JSON request and returns [status code, decoded body].
     */
    protected function api(string $method, string $uri, ?string $token = null, ?array $body = null): array
    {
        $headers = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
        if ($token !== null) {
            $headers['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
        }

        $this->client->request($method, $uri, [], [], $headers, $body !== null ? json_encode($body) : null);
        $response = $this->client->getResponse();

        return [$response->getStatusCode(), json_decode((string) $response->getContent(), true)];
    }

    protected function login(string $email, string $password = self::PASSWORD): string
    {
        [$status, $data] = $this->api('POST', '/api/auth/login', null, ['email' => $email, 'password' => $password]);
        $this->assertSame(200, $status, 'Login failed for ' . $email);

        return $data['token'];
    }

    /**
     * Registers a brand-new customer and returns their token (no reservations yet).
     */
    protected function newCustomer(): string
    {
        [$status, $data] = $this->api('POST', '/api/auth/register', null, [
            'email' => 'customer.' . bin2hex(random_bytes(5)) . '@example.com',
            'password' => 'secret12',
            'firstName' => 'Test',
            'lastName' => 'Customer',
            'phoneNumber' => '0712345678',
        ]);
        $this->assertSame(201, $status, 'Registration failed: ' . json_encode($data));

        return $data['token'];
    }

    protected function firstBusinessTypeId(): int
    {
        [, $types] = $this->api('GET', '/api/business-types');

        return $types[0]['id'];
    }

    protected function firstCategoryId(): int
    {
        [, $categories] = $this->api('GET', '/api/categories');

        return (int) $categories[0]['id'];
    }

    /**
     * Creates a fresh package as the given business and returns its data.
     */
    protected function createPackage(string $businessToken, array $overrides = []): array
    {
        [$status, $data] = $this->api('POST', '/api/packages', $businessToken, $overrides + [
            'name' => 'Test Box ' . uniqid(),
            'description' => 'A surprise test package',
            'price' => 15,
            'originalPrice' => 30,
            'weightGrams' => 900,
            'categoryId' => $this->firstCategoryId(),
        ]);
        $this->assertSame(201, $status, 'Package creation failed: ' . json_encode($data));

        return $data;
    }

    /**
     * Opening hours in the format the API expects: the same interval every day.
     */
    protected static function hoursEveryDay(string $open, string $close): array
    {
        return array_fill_keys(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], ['open' => $open, 'close' => $close]);
    }

    protected static function nonStopHours(): array
    {
        return self::hoursEveryDay('00:00', '24:00');
    }

    protected function notificationTitles(string $token): array
    {
        [, $data] = $this->api('GET', '/api/notifications', $token);

        return array_column($data['notifications'], 'title');
    }

    protected function notificationMessages(string $token): array
    {
        [, $data] = $this->api('GET', '/api/notifications', $token);

        return array_column($data['notifications'], 'message');
    }

    protected function entityManager(): \Doctrine\ORM\EntityManagerInterface
    {
        return static::getContainer()->get('doctrine.orm.entity_manager');
    }
}

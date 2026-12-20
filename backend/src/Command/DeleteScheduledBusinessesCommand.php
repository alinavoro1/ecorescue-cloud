<?php

namespace App\Command;

use App\Repository\BusinessRepository;
use App\Service\AccountDeletionService;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\Scheduler\Attribute\AsCronTask;

/**
 * Deletes the businesses an administrator removed during the day. They are scheduled for midnight;
 * running every hour also catches up if the worker was not running at 00:00.
 */
#[AsCommand(
    name: 'app:businesses:delete-scheduled',
    description: 'Deletes the businesses whose scheduled deletion time has passed',
)]
#[AsCronTask('0 * * * *')]
class DeleteScheduledBusinessesCommand extends Command
{
    public function __construct(
        private readonly BusinessRepository $businessRepository,
        private readonly AccountDeletionService $accountDeletionService,
    ) {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);

        $due = $this->businessRepository->createQueryBuilder('b')
            ->where('b.scheduled_deletion_at IS NOT NULL')
            ->andWhere('b.scheduled_deletion_at <= :now')
            ->setParameter('now', new \DateTimeImmutable())
            ->getQuery()
            ->getResult();

        foreach ($due as $business) {
            $name = $business->getName();
            $cancelled = $this->accountDeletionService->deleteBusiness($business);
            $io->writeln(sprintf('Deleted "%s" (%d reservation(s) cancelled).', $name, $cancelled));
        }

        $io->success(sprintf('%d business(es) deleted.', count($due)));

        return Command::SUCCESS;
    }
}

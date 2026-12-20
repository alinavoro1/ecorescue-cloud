<?php

namespace App\Command;

use App\Service\ReservationExpiryService;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\Scheduler\Attribute\AsCronTask;

#[AsCommand(
    name: 'app:orders:expire-reservations',
    description: 'Cancels reservations that were not picked up by their pickup deadline and notifies customers and businesses',
)]
#[AsCronTask('*/5 * * * *')]
class ExpireReservationsCommand extends Command
{
    public function __construct(
        private readonly ReservationExpiryService $reservationExpiryService,
    ) {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $count = $this->reservationExpiryService->expireOverdueReservations();

        (new SymfonyStyle($input, $output))->success(sprintf('Expired %d reservation(s).', $count));

        return Command::SUCCESS;
    }
}

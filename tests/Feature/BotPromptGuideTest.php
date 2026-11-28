<?php

use Symfony\Component\Process\Process;

it('opens and closes the master prompt guide without editing or submitting the bot form', function () {
    $process = new Process(['node', base_path('tests/support/bot-prompt-guide.test.mjs')]);
    $process->run();

    expect($process->isSuccessful())->toBeTrue($process->getErrorOutput());
});

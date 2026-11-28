<?php

use Illuminate\Support\Facades\Process;

it('translates frontend copy across all six languages and localizes widget controls', function () {
    $result = Process::path(base_path())->run('node tests/support/localization.test.mjs');

    expect($result->successful())->toBeTrue("Localization checks failed:\n".$result->errorOutput());
});

it('detects the host app language and follows language changes in embedded widgets', function () {
    $result = Process::path(base_path())->run('node tests/support/widget-host-language.test.mjs');

    expect($result->successful())->toBeTrue("Host language checks failed:\n".$result->errorOutput());
});

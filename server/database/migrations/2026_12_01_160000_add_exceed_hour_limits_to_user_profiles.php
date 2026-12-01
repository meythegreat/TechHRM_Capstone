<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('user_profiles') || Schema::hasColumn('user_profiles', 'exceed_hour_limits')) {
            return;
        }

        Schema::table('user_profiles', function (Blueprint $table) {
            $table->boolean('exceed_hour_limits')->default(false)->after('special_hours_request');
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('user_profiles') || ! Schema::hasColumn('user_profiles', 'exceed_hour_limits')) {
            return;
        }

        Schema::table('user_profiles', function (Blueprint $table) {
            $table->dropColumn('exceed_hour_limits');
        });
    }
};

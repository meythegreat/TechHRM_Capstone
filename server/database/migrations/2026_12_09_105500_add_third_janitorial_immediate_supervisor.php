<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('janitorial_groups') || Schema::hasColumn('janitorial_groups', 'tertiary_immediate_supervisor_user_id')) {
            return;
        }

        Schema::table('janitorial_groups', function (Blueprint $table) {
            $table->unsignedBigInteger('tertiary_immediate_supervisor_user_id')->nullable()->after('secondary_immediate_supervisor_user_id');
            $table->index('tertiary_immediate_supervisor_user_id', 'jg_tertiary_immediate_idx');
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('janitorial_groups') || ! Schema::hasColumn('janitorial_groups', 'tertiary_immediate_supervisor_user_id')) {
            return;
        }

        Schema::table('janitorial_groups', function (Blueprint $table) {
            $table->dropIndex('jg_tertiary_immediate_idx');
            $table->dropColumn('tertiary_immediate_supervisor_user_id');
        });
    }
};

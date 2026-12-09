<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('janitorial_groups')) {
            return;
        }

        Schema::table('janitorial_groups', function (Blueprint $table) {
            if (! Schema::hasColumn('janitorial_groups', 'departments')) {
                $table->json('departments')->nullable()->after('department');
            }
            if (! Schema::hasColumn('janitorial_groups', 'secondary_immediate_supervisor_user_id')) {
                $table->unsignedBigInteger('secondary_immediate_supervisor_user_id')->nullable()->after('immediate_supervisor_user_id');
                $table->index('secondary_immediate_supervisor_user_id', 'jg_secondary_immediate_idx');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('janitorial_groups')) {
            return;
        }

        Schema::table('janitorial_groups', function (Blueprint $table) {
            if (Schema::hasColumn('janitorial_groups', 'secondary_immediate_supervisor_user_id')) {
                $table->dropIndex('jg_secondary_immediate_idx');
                $table->dropColumn('secondary_immediate_supervisor_user_id');
            }
            if (Schema::hasColumn('janitorial_groups', 'departments')) {
                $table->dropColumn('departments');
            }
        });
    }
};

package com.f2r.payroll.repository;

import com.f2r.payroll.entity.WorkSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface WorkScheduleRepository extends JpaRepository<WorkSchedule, Long> {

    @Query("""
        SELECT DISTINCT w FROM WorkSchedule w
        LEFT JOIN FETCH w.location
        LEFT JOIN FETCH w.timesheets t
        LEFT JOIN FETCH t.employee
        WHERE w.workDate >= :startDate AND w.workDate < :endDate
        ORDER BY w.workDate ASC, w.id ASC
        """)
    List<WorkSchedule> findByDateRangeWithDetails(
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);

    @Query("""
        SELECT DISTINCT w FROM WorkSchedule w
        LEFT JOIN FETCH w.location
        LEFT JOIN FETCH w.timesheets t
        LEFT JOIN FETCH t.employee
        WHERE w.id = :id
        """)
    Optional<WorkSchedule> findByIdWithDetails(@Param("id") Long id);

    @Query("""
        SELECT w.unitPrice, w.quantity, w.mealAllowance, w.casualWage, w.prePaymentAmount, SUM(t.wage)
        FROM WorkSchedule w
        LEFT JOIN w.timesheets t
        WHERE w.workDate >= :startDate AND w.workDate < :endDate
        GROUP BY w.id, w.unitPrice, w.quantity, w.mealAllowance, w.casualWage, w.prePaymentAmount
        """)
    List<Object[]> findMonthlyScheduleFinancials(
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);

    boolean existsByLocationId(Long locationId);
}

package com.f2r.payroll.repository;

import com.f2r.payroll.entity.Timesheet;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface TimesheetRepository extends JpaRepository<Timesheet, Long> {

    @Query("""
        SELECT t FROM Timesheet t
        JOIN FETCH t.workSchedule ws
        WHERE t.employee.id = :employeeId
          AND ws.workDate >= :startDate AND ws.workDate < :endDate
        ORDER BY ws.workDate ASC, ws.id ASC
        """)
    List<Timesheet> findByEmployeeAndDateRange(
            @Param("employeeId") String employeeId,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);

    @Query("""
        SELECT t.employee.id, SUM(t.wage)
        FROM Timesheet t
        WHERE t.workSchedule.workDate >= :startDate AND t.workSchedule.workDate < :endDate
        GROUP BY t.employee.id
        """)
    List<Object[]> sumWageGroupByEmployee(
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);
}

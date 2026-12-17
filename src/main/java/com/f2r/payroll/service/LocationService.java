package com.f2r.payroll.service;

import com.f2r.payroll.entity.Location;
import java.util.List;

public interface LocationService {
    List<Location> getAllLocations();
    Location createLocation(String name);
    Location updateLocation(Long id, String name);
    void deleteLocation(Long id);
}

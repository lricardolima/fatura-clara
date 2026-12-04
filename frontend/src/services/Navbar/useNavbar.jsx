import { useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { logoutUser } from '../Auth/loginRequests';
import { UserContext } from '../UserContext';

const useNavbar = () => {
    const { user, setUser } = useContext(UserContext);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const navigate = useNavigate();

    const handleDropdownToggle = () => {
        setDropdownOpen(!dropdownOpen);
    };

    const handleLogout = async () => {
        try {
            await logoutUser();
            setUser(null);
            navigate('/login');
        } catch (error) {
            console.error('Failed to logout', error);
        }
    };

    return {
        user,
        dropdownOpen,
        handleDropdownToggle,
        handleLogout,
    };
};

export default useNavbar;

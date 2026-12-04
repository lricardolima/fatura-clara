import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { fetchCurrentUser } from './Auth/loginRequests.jsx';
import { UserContext } from './UserContext';

export default function UserProvider({ children }) {
    const [user, setUser] = useState(null);

    useEffect(() => {
        const fetchUser = async () => {
            try {
                const currentUser = await fetchCurrentUser();
                setUser(currentUser);
            } catch (error) {
                console.error('Failed to fetch user', error);
            }
        };
        fetchUser();
    }, []);

    return <UserContext.Provider value={{ user, setUser }}>{children}</UserContext.Provider>;
}

UserProvider.propTypes = { children: PropTypes.node.isRequired };
